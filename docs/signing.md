# The signed audit feed

loaves.pub signs its state as RFC 125 ("Registry identity and signing") requires, in the wire Oven verifies: a root key a reader pins, online keys the root delegates, an envelope signed for every event of the log, and a checkpoint over a log accumulator that proves the feed complete and an extension of every earlier one. [`src/signing.incn`](../src/signing.incn) implements the feed, [`src/statements.incn`](../src/statements.incn) the statements beside index files and manifests, and [`tests/fixtures/signed-feed`](../tests/fixtures/signed-feed) is a small signed feed to verify against, with a walk through its envelopes and the verdict on each tampered copy.

The feed is version 2: a head, `audit/v2/head.comic`, and numbered segments, `audit/v2/segments/NNNNNN.comic`, on the `index` branch, served at the same paths below the base. Each is one COMIC document whose root is a model of the registry contract's `audit_feed` module, written by its `RecordCodec`. The event files under `events/` are unchanged by signing: the feed names each one by its id and carries its signature.

## Keys and ids

| term | form |
|---|---|
| key | Ed25519, 32 raw bytes |
| key id | lowercase hex SHA-256 of the 32 raw bytes, with no prefix |
| registry id | the key id of the root |
| pin | `ed25519:` followed by the standard padded base64 of the key's DER SubjectPublicKeyInfo, as RFC 117's `root-keys` spells it; a registry configuration's `id` is `sha256:` followed by the registry id |
| signature | the 64-byte Ed25519 signature as lowercase hex, with no prefix |

`keys/root` on the `index` branch names the root: one `RegistryRoot`, whose `registry` is the registry id and `root` the root's pin. The fixture's:

```text
n_909cb584693c00.RegistryRoot = Record { root: string, registry: string }

n_909cb584693c00.RegistryRoot << (
    root="ed25519:MCowBQYDK2VwAyEAGSv+y1QUn4lq6tAu9XWXYYXXywUud8DEzULS4D2R1e8=",
    registry="d8bf0d2a919381bc2b2cffc2cac9df0b0c611c794f798f80e582bef9c116a88e",
)
```

A reader pins both through its registry configuration and refuses a feed under any other root. `check` refuses a `keys/root` whose `registry` is not its root's key id.

## Signed preimages

Every signature is PureEd25519 (RFC 8032) over UTF-8 lines, each ending in LF, the last one included, with nothing else. Numbers are canonical decimal; digests are lowercase hex with no prefix.

| signed by | preimage |
|---|---|
| the root, delegating a key | `incan-registry-delegation-v1`, `registry=<registry id>`, `key-kind=ed25519`, `key=<raw key hex>` |
| the root, revoking a key | `incan-registry-key-revocation-v1`, `registry=<registry id>`, `key=<key id>`, `sequence=<the revocation's sequence>`, `reason=<one line>` |
| a delegated key, a statement | `incan-registry-statement-v1`, `registry=<registry id>`, `key=<key id>`, `kind=<event or checkpoint>`, `sequence=<the envelope's sequence, or the checkpoint's length>`, `payload-sha256=<SHA-256 of the payload>` |
| a delegated key, a statement on one event | as a statement of kind `event`, with two lines directly after `sequence=`: `package=<scope>/<name>` and `version=<version>`, the event's subject as an advisory's payload spells it (a scope-only event gives `package=<scope>/` and `version=`) |
| the delegated key that signed v1's final checkpoint, the transition | `incan-registry-feed-transition-v1`, `registry=<registry id>`, `key=<key id>`, `previous-feed=<v1's path>`, `previous-head=<v1's final head>`, `previous-length=<v1's final length>`, `previous-timestamp=<v1's final checkpoint timestamp>` |

A delegated key signs every envelope that is not a key envelope as a statement of kind `event` at the envelope's sequence, over a payload:

| envelope | payload |
|---|---|
| `statement` | the event file's bytes, so `payload-sha256` is the hex of the event id |
| `advisory` | the lines `incan-registry-advisory-v1`, `id=<the event id's 64 hex digits>`, `package=<scope>/<name>`, `version=<version>`, `action=<publish or withdraw>`, `reason=<the advisory's text>`, then for a withdrawal only `withdraws=<the withdrawn advisory's event id digits>` |
| `revoke` | the lines `incan-registry-revocation-v1`, `kind=<publisher or artifact>`, `target=<one line>`, `reason=<one line>` |

The checkpoint's payload is `incan-registry-checkpoint-v1`, `head=<accumulator>`, `length=<envelopes covered>`, `timestamp=<Unix seconds>`, signed as a statement of kind `checkpoint` whose sequence is its length.

An advisory's, a revocation's or a key revocation's reason is one line of at most 1,024 UTF-8 bytes (`REASON_BYTES`), so an advisory's text is one line. `revoke-key` refuses a longer reason, and a reader refuses a feed holding one.

## The head

`audit/v2/head.comic` is one `FeedHead`, written again whenever the feed grows or is signed:

| field | meaning |
|---|---|
| `registry` | the registry id |
| `transition` | present when the feed continues a v1 feed ([The transition from v1](#the-transition-from-v1)); absent for a feed that began at v2 |
| `checkpoint` | the latest checkpoint, absent until the first `sign`: `head` (the accumulator after `length` envelopes), `length`, `timestamp` (Unix seconds), `key` (the delegated key id) and `signature` |
| `segments` | one `SegmentSummary` per segment, in order: `first_sequence`, `count`, `head` (the accumulator after its last envelope) and `digest` (`sha256:` and the SHA-256 of the segment file's bytes) |

## Segments

`audit/v2/segments/NNNNNN.comic` is segment n, with n counted from 1 and written with six digits. It is one `FeedSegment`: `registry`, `first_sequence`, `previous_head` (the accumulator before its first envelope, which for segment 1 is the seed) and `envelopes`. Every segment but the last holds exactly 100 envelopes (`SEGMENT_SIZE`) and never changes once full. The last holds 1 to 100 envelopes and is written again until it is full, and the next envelope opens the next segment.

Sequences count from 1 across the whole feed, one per envelope. An envelope is one variant of `Envelope`, its model's fields in declaration order:

| envelope | fields | meaning |
|---|---|---|
| `delegate` (`Delegate`) | `sequence`, `key` (raw key hex), `key_kind` (`Ed25519`), `signature` | the root authorizes `key` from this position on |
| `revoke-key` (`RevokeKey`) | `sequence`, `key` (a key id), `reason`, `signature` | the root ends `key`: it signs no envelope after this position, and no checkpoint after it |
| `statement` (`Statement`) | `sequence`, `key`, `kind` (the event's kind), `file` (its file name under `events/`), `event_id` (`sha256:` and the SHA-256 of the file's bytes), `subject` (the event's scope, name and version), `signature` | a delegated key in force states one event of the log other than an advisory |
| `advisory` (`Advisory`) | `sequence`, `key`, `file`, `event_id`, `subject` (`scope`, `name`, `version`), `action` (`Publish` or `Withdraw`), `reason`, `signature`, and for a withdrawal `withdraws` (the event id of the advisory it withdraws) | a delegated key in force states one `advisory` event, carrying every field its signature covers, so a consumer acts on it without fetching the event. A withdrawal is a log event of its own: `file` and `event_id` name its own event file, and a reader clears the advisory `withdraws` names. `loaves-pub` writes no withdrawal yet |
| `revoke` (`Revoke`) | `sequence`, `key`, `kind` (`Publisher` or `Artifact`), `target`, `reason`, `signature` | a delegated key in force withdraws trust from a publisher identity or an artifact; no event file stands behind it; `loaves-pub revoke` writes it ([Revoking a publisher or an artifact](#revoking-a-publisher-or-an-artifact)) |

Statements and advisories state the events of `events/` in log order: the k-th of them states the k-th event, a statement naming exactly its kind, file, id and subject, and an advisory its file, id, subject and text with action `Publish`. Key envelopes and revocations live only in the feed, so sequence numbers count envelopes, not events. Events the feed does not state yet are not part of the registry's signed state.

## The log accumulator

The seed, the accumulator before envelope 1, is the lowercase hex SHA-256 of the transition's signed preimage when the head has a `transition`, so the chain commits to v1's final checkpoint, and 64 ASCII zeroes for a feed that began at v2.

After each envelope, the accumulator is the lowercase hex SHA-256 of these UTF-8 lines, each ending in LF:

```text
incan-registry-log-v2
previous=<the accumulator before it>
envelope=<delegate, revoke-key, statement, advisory or revoke>
<field>=<value>
```

with one `<field>=<value>` line for every field of the envelope's model in declaration order: the field's name with hyphens for underscores, a number in decimal, an enum as its value (`ed25519`, the event kind, `publish`, `publisher`), a `subject` as its `scope`, `name` and `version` lines, and an optional field only when it is present (an advisory's `withdraws`, which a publication never has). A `statement`'s lines after `envelope=` are therefore `sequence`, `key`, `kind`, `file`, `event-id`, `scope`, `name`, `version` and `signature`. The accumulator commits to each envelope whole, its signature included, not only to what the signature covers. A reader builds these lines from the decoded segment and never re-encodes an envelope. A checkpoint's `head` is the accumulator after its `length` envelopes.

## The transition from v1

A feed that continues a v1 feed states the whole log again from sequence 1 and names v1's final checkpoint in its head's `transition`:

| field | meaning |
|---|---|
| `previous_feed` | `audit/v1.json`, the path of the v1 feed |
| `previous_head`, `previous_length`, `previous_timestamp` | v1's final checkpoint: its head, its length and its timestamp |
| `key` | the id of the delegated key that signed that checkpoint; a `delegate` of the feed must name it |
| `signature` | that key's signature over the transition preimage |

The delegated key signs the transition, not the root. A reader verifies it after walking the v2 segments, under the key their delegations show in force at v1's final length (`previous_length`). The v1 feed is not served beside v2, and a reader keeps no v1 observation: an older stored observation is treated as absent, so the reader walks the whole feed again and its result replaces the older record. `signature` is absent only in the commit that converts the registry to v2, and the sign job's first run signs it with that key. Until then `check` reports the transition as awaiting its signature and refuses a checkpoint, and `check --signed` refuses the feed.

## Statements on index files and manifests

A resolver reads index files and manifests one at a time, so each carries a statement of its own beside it, at the same path followed by `.statement`:

| file | statement kind |
|---|---|
| `index/<scope>/<name>`, the sparse index file | `index` |
| `<scope>/<name>/<version>/loaf.toml` and `assets.comic` under each reserved scope (`c/`, `crates-io/` and the authored scopes), and the same under a superseded revision's `r<N>/` | `manifest` |
| `catalog/policy.comic`, the registry's policy, whose `registry_builder` a consumer holds to the bake identity it pins | `policy` |

A statement is one `FileStatement`: `kind` (`Index`, `Manifest` or `Policy`), `registry`, `key` (the delegated key id), `sequence`, `payload_sha256` (the hex SHA-256 of the file's bytes) and `signature`. The fixture's statement on `index/crates-io/gadget`:

```text
n_6c3fb03e565a00.StatementKind = Enum { Index, Manifest, Policy }

n_87257106d48000.FileStatement = Record {
    kind: n_6c3fb03e565a00.StatementKind
    signature: string
    payload_sha256: string
    key: string
    registry: string
    sequence: i64
}

n_87257106d48000.FileStatement << (
    kind=Index,
    signature="4f40c62d6b0d6047f3bc2a9f85c200e74f04d71ff22a16bc81fbc124fba9a824113a96fe77783de8ac943c7942d1a3f193d2ee10be57d4ef56ee34f8b3b8f904",
    payload_sha256="2545a0636d5dc205f695572b142d479b80e317e9f04809a4770e5fb95507952f",
    key="4ddd6ee8f1b69ef1d231c0086423e53895687ead97beac1bd286ae0932038113",
    registry="d8bf0d2a919381bc2b2cffc2cac9df0b0c611c794f798f80e582bef9c116a88e",
    sequence=7,
)
```

The signature is the statement preimage above, of kind `index`, `manifest` or `policy`, over the file's exact served bytes, with one more line after `kind=`: `path=<the file's path below the served base>`, so a statement for one file cannot pass for another's:

```text
incan-registry-statement-v1
registry=<registry id>
key=<key id>
kind=index
path=index/crates-io/serde
sequence=14165
payload-sha256=<SHA-256 of the file>
```

`payload_sha256` is repeated in the statement only so a stale one is found without verifying it. `sequence` is the length of the audit feed when the file was signed. A file whose bytes have not changed keeps its statement from an earlier length; `sign` signs a new statement for every file whose bytes changed and removes the statement of a file that is gone. An index file's statement is current only from the latest `statement` or `advisory` envelope naming its package (`scope` and `name` both present) on: `sign` signs it again when its `sequence` is earlier than that envelope's, bytes changed or not, since an event can leave the file's bytes as they were (a second attestation of a binding, a repeated fact or asset, a yank of a yanked version, or a yank and unyank in one run). A scope-only subject names no package. Envelope and checkpoint statements have no `path=` line.

## Revoking a publisher or an artifact

`loaves-pub revoke publisher|artifact TARGET --key PEM --reason TEXT` appends one `revoke` envelope, signed by a delegated key in force, and `sign` then gives the checkpoint that puts it in force for readers. The `revoke` workflow does both with the online key, verifies the result with `check --signed` and pushes `index`.

A reader compares a revocation with an authored version by exact text, and Oven refuses a revocation in any other spelling as malformed, together with every authored version it was about to select. So `revoke` writes a target only in its one spelling:

| kind | target | what a reader then refuses |
|---|---|---|
| `publisher` | the workflow identity an authored index line records as `publisher`: `https://github.com/OWNER/REPOSITORY/.github/workflows/FILE@REF`, with a full `refs/` name | every authored version that identity published |
| `artifact` | a source Loaf digest, `sha256:` and 64 lowercase hex digits, as an index line's `cksum` | the version whose source Loaf it is |

A target is revoked once; a second `revoke` of it is refused. The root key signs key envelopes only, so it does not revoke a publisher or an artifact. A revocation does not change the log or the index: the version stays listed, and a `trusted-publisher remove` event is what stops further publications by an identity ([authored-loaves.md](authored-loaves.md)).

## Verifying

1. Refuse `keys/root` and the feed unless the registry id and root equal the pinned values.
2. Read the head, and refuse one that has no checkpoint or whose transition is unsigned. A reader holding a v2 observation refuses a head whose transition differs from the one observed, present or absent; a reader holding none accepts either. A reader keeps no v1 observation and treats an older stored one as absent.
3. Fetch the segments past the observed length (with no observation, every segment), one at a time. Refuse a segment whose bytes are not the `digest` its summary states, whose `registry` is not the head's, whose `first_sequence` or number of envelopes is not its summary's, that is not the last and holds other than 100 envelopes, or whose `previous_head` is not the accumulator before its first envelope. Refuse an envelope that is omitted, repeated or reordered. Fold the accumulator over the envelopes and refuse a segment whose chain does not end at its summary's `head`.
4. Verify each envelope at its position: a `delegate` or `revoke-key` under the root, and any other under a key the root delegated at an earlier position and has not revoked at or before this one. A reader that fetches the event file a `statement` names refuses it unless its bytes have the envelope's `event_id` and its kind is the envelope's `kind`.
5. After the walk, verify a present transition under its `key`, which the feed's delegations must show in force at v1's final length (`previous_length`).
6. Refuse a checkpoint whose `length` names no prefix of the feed or whose `head` is not the accumulator after `length` envelopes, and, with a transition, one shorter than `previous_length` or dated before `previous_timestamp` (equal values pass). Verify its signature under a key still in force at its length.
7. Refuse a checkpoint older than one already observed, one with a smaller length, one with a different head at the same length, and one whose accumulator at an earlier observed length differs from that observation's head. RFC 125's default staleness bound is seven days, and it does not apply offline.
8. Verify an index file or manifest by its statement: refuse it unless `registry` and `kind` match, `sequence` is at most the trusted checkpoint's length, the key was delegated at or before `sequence` and not revoked by then, and the signature verifies over the file's bytes and the path it was fetched at. Refuse an index file's statement whose `sequence` is earlier than the latest `statement` or `advisory` envelope within the checkpoint naming its package.

`loaves-pub check` verifies the whole feed this way against the log on disk whenever `keys/root` names a root. It reports a checkpoint short of the feed, events the feed does not state yet and a transition awaiting its signature; with `--signed` it refuses each of them, a file whose statement is missing or signs older bytes, and an index file whose statement predates the latest envelope naming its package.

The registry signs a new checkpoint at least daily, and whenever it signs new events; the same run signs a statement for every index file or manifest whose bytes changed, and for every index file whose package an envelope of the run names. `sign` refuses to date a checkpoint before the last one, or before v1's final checkpoint (`previous_timestamp`).
