# A producer-signed audit feed

A small registry log signed by `loaves-pub` exactly as [docs/signing.md](../../../docs/signing.md) specifies, for a consumer to replay. Every file is the tool's own output: the log was written with `publish` and `advise`, the feed with `delegate`, `sign` and `revoke-key`. Its keys are fixture keys, published here so a consumer can mint further variants: never trust them for anything else.

| path | what it is |
|---|---|
| `events/` | the four events the feed signs, one COMIC document each: two publishes, each followed by an advisory |
| `keys/root` | the root the feed is verified from (a `RegistryRoot`) |
| `registration.toml` | the same root as an RFC 117 registration's `id` and `root-keys`; the fixture is read as bytes, so it names no endpoint |
| `audit/v2/head.comic`, `audit/v2/segments/000001.comic` | the feed: 7 envelopes in one segment, under a checkpoint at 7 |
| `earlier/` | the same feed as first signed: 3 envelopes under an earlier checkpoint at 3, with its own copy of `keys/root` |
| `variants/<name>/` | tampered copies of the feed, each with its own copy of `keys/root` |
| `index/crates-io/widget`, `index/crates-io/gadget` and their `.statement` files | the index files `loaves-pub build` renders from `events/`, each with its `index` statement: widget's signed by key A at sequence 3, when it was written, and gadget's by key B at sequence 7. A file that has not changed since it was signed keeps its statement, and a statement made before its key's revocation stays valid |
| `fixture-keys/` | the fixture's private keys as PEM: `root.pem`, `online-a.pem` (key A) and `online-b.pem` (key B) |

The feed begins at v2, so its head has no `transition` and segment 1's `previous_head` is 64 zeroes.

## The envelopes

| sequence | envelope | signed by |
|---|---|---|
| 1 | `delegate` of key A | root |
| 2 | statement: `publish` of `crates-io/widget 1.0.0` (its event file's id) | A |
| 3 | `advisory` on `crates-io/widget 1.0.0`, action `publish` | A |
| 4 | `revoke-key` of key A | root |
| 5 | `delegate` of key B | root |
| 6 | statement: `publish` of `crates-io/gadget 2.0.0` | B |
| 7 | `advisory` on `crates-io/gadget 2.0.0`, action `publish` | B |

The checkpoint at 7 is signed by B. `earlier/` holds envelopes 1 to 3 under A's checkpoint at 3, and its checkpoint `head` is the accumulator of the full feed at 3, so the later feed extends it.

## Verdicts

| feed | verdict |
|---|---|
| `audit/v2` | accepted: both advisories in effect |
| `earlier/`, then `audit/v2` | accepted: the newer checkpoint is later, longer, and its accumulator at 3 is the earlier head |
| `audit/v2`, then `earlier/` | refused: older and shorter than the observed checkpoint |
| `variants/payload-changed` | refused: envelope 3 says `withdraw`, which its signature does not cover (and the log's advisory is published) |
| `variants/envelope-omitted` | refused: envelope 2 is missing, so the sequence breaks |
| `variants/head-changed` | refused: the checkpoint's head is not the accumulator at 7 |
| `variants/revoked-key-signs` | refused: envelope 6 is signed by A after its revocation at 4 |

Each variant's segment summary in its head states the tampered segment's own digest and chain, so a reader refuses it for the tampering itself rather than for a digest mismatch.
