# Authored Loaves

An authored Loaf is a package its publisher writes, packages and signs, published under a scope the registry has opened for authored publication ([RFC 125](https://github.com/encero-systems/incan/blob/main/workspaces/docs-site/docs/RFCs/125_incan_pub_loaf_registry_and_baked_asset_distribution.md), "Publishing a Loaf" and "Source Loaves"). An adoption scope (`c`, `crates-io`; [policy.md](policy.md)) never takes an authored publication, and an authored scope never takes an adoption.

## Names and paths

| item | form |
|---|---|
| package name | `<scope>/<name>`; scope and name each match `[a-z0-9][a-z0-9-]*` and are at most 64 characters |
| version | SemVer, published once and never replaced |
| index file | `index/<scope>/<name>`, one line per version |
| manifests | `<scope>/<name>/<version>/loaf.toml`, the publisher's manifest byte for byte, and `<scope>/<name>/<version>/assets.json` beside it |
| source Loaf archive | `ghcr.io/encero-systems/loaves.pub/<scope>/<name>`, tag `<version>` with `+` written `_` |
| baked units | the same repository, tag `<version>-<12 hex of the binding>`, as for adopted Loaves |
| publisher evidence | the publisher's Sigstore bundles and yank requests, stored at `content/sha256/<hex>` on the `index` branch |

A scope is open for authored publication while a trusted publisher is in force for it. Only reserved scopes ([policy.md](policy.md)) open while the registry has no community accounts.

## Events

| event | subject | meaning | admission |
|---|---|---|---|
| `trusted-publisher` | the scope | adds or removes one identity allowed to publish under the scope | the scope is reserved and is not an adoption scope; an `add` names an identity not already in force, and a `remove` names one that is |
| `publish` | `<scope>/<name>@<version>` | the source Loaf exists, signed by a trusted publisher | see [Admitting a publication](#admitting-a-publication) |
| `asset` | `<scope>/<name>@<version>` | a baked unit for one binding is available | as for an adopted Loaf ([external-source-record.md](external-source-record.md)); a `publisher` asset rests on the publisher's attestation, see [Units a publisher bakes](#units-a-publisher-bakes) |
| `yank`, `unyank` | `<scope>/<name>@<version>` | the version is skipped by new resolutions, or no longer | the publisher's attested request; see [Yanking](#yanking) |
| `advisory` | `<scope>/<name>@<version>` | governance | as for an adopted Loaf |

A `trusted-publisher` event's payload:

```json
{"action":"add","issuer":"https://token.actions.githubusercontent.com","provider":"github-actions","ref":"refs/tags/v*","repository":"encero-systems/<repo>","workflow":".github/workflows/<file>.yml"}
```

`ref` is a full ref name, or a prefix ending in `*`. An identity is in force from its `add` until a `remove` with the same `repository`, `workflow` and `ref`. Every event carries the envelope of [external-source-record.md](external-source-record.md), and the signed audit feed signs it ([signing.md](signing.md)).

An authored `publish` event's payload:

| member | meaning |
|---|---|
| `source` | `archive`, the source Loaf digest (`sha256:` and 64 hex digits); `bytes`, its size; `location`, its GHCR `registry`, `repository` and `tag` |
| `manifest` | the digest of the archive's `loaf.toml`, whose bytes `content/` holds |
| `facets` | the facet kinds the source Loaf carries, sorted: `incan` when it holds Incan sources, `rust` when its manifest declares a Rust facet |
| `publisher` | the verified certificate identity: `identity` (`https://github.com/<repository>/<workflow>@<ref>`), `issuer`, `repository`, `workflow`, `ref` and `commit` |
| `attestation` | `bundle`, the digest of the stored Sigstore bundle, and `url`, GitHub's attestation page for it |

## Admitting a publication

The publisher's workflow packages the source Loaf, attests the archive with GitHub's build-provenance attestation (a Sigstore bundle with a keyless certificate for the workflow identity and a transparency-log entry), and attaches the archive and the bundle to a release of its repository. The `admit-publication` workflow takes that release (its repository, tag, the two asset names and the attestation page) and runs `loaves-pub admit-publication`, which:

1. Verifies the bundle against the archive with `gh attestation verify`, requiring the issuer, repository, workflow and ref of a trusted publisher in force for the scope. This checks the certificate chain, the transparency-log inclusion, and that the attested subject is the archive's digest. The bundle must carry a transparency-log entry (RFC 125). GitHub attests a private repository's builds with its own Sigstore instance, which logs nothing, so a trusted publisher's repository is public.
2. Unpacks the archive under the rules adoption extracts with: agreeing tar headers, relative printable paths, no case-fold collisions.
3. Requires `loaf.toml` at the archive's root, with `[project]` `name` equal to `<scope>/<name>` and `version` equal to the subject's, and no `path` dependency.
4. Refuses a `(name, version)` already published.
5. Stores the archive in the blob store and the manifest and bundle under `content/`, and appends the `publish` event, which the log keeps only if it folds.

The workflow then runs `check`, pushes the archive with `loaves-pub push-authored`, admits the units the release carries ([Units a publisher bakes](#units-a-publisher-bakes)), pushes `index`, and dispatches `sign`, which signs the events and the new files. A trusted publisher is recorded with `loaves-pub trusted-publisher add SCOPE --repository OWNER/NAME --workflow PATH --ref REF`, and ended with `remove`.

`check` re-verifies a publication offline:
- the stored bundle's digest;
- that the bundle carries a transparency-log entry;
- that the bundle's in-toto subject is the archive digest;
- that the recorded identity matches a trusted publisher in force at the event's position;
- the manifest digest;
- with `--blobs`, the archive's digest.

## Units a publisher bakes

A publisher may bake units of its own version and publish them beside the source Loaf, at publication or later, from the same kind of release: the asset archives and one Sigstore bundle whose subjects name every archive (and the source Loaf, when both arrive together). The `admit-publication` workflow takes the asset names as a pattern, `assets`, and runs `loaves-pub admit-publisher-assets SCOPE/NAME VERSION --assets DIR --bundle FILE --attestation-url URL`, after the source Loaf when the release carries one; a release that only adds units names no `archive`.

An asset archive is written with the rules of a source Loaf archive and holds nothing but:

| member | content |
|---|---|
| `artifact.json` | what the unit says about itself |
| `payload` | the unit's library |
| `artifacts/…` | the unit's other files, at their paths in its store entry |

`artifact.json` is a JSON object with at least these members; others are the producer's own and are not read:

| member | value |
|---|---|
| `loaf`, `version` | the published version: `<scope>/<name>` and its version |
| `source_digest` | the digest of the published source Loaf the unit was baked from |
| `unit`, `entry` | the unit's identity (RFC 124), the same `sha256:` identity in both |
| `payload_digest` | the digest of `payload`, with or without its `sha256:` prefix |
| `toolchain`, `target`, `profile`, `features` | the binding: the exact Rust compiler, the target triple, `debug` or `release`, and the sorted feature list |
| `incan` | the Incan toolchain that baked it: `incan@` and its 40-digit commit |

`admit-publisher-assets`:

1. Reads every archive and checks the above against the publication, so a unit baked from another source Loaf, or for another version, is refused.
2. Skips a unit the version already has in the same archive, and refuses another archive for it: one unit identity names one archive.
3. Verifies the bundle against each new archive with `gh attestation verify`, as for the source Loaf.
4. Stores the bundle under `content/`, pushes the units to the version's repository under each binding's tag, and pulls each back without credentials.
5. Appends one `asset` event per unit: builder `publisher`, `attestation` the attestation page, `toolchain` the Incan toolchain, and `publisher`, the verified run (`identity`, `issuer`, `repository`, `workflow`, `ref`, `commit`) with `bundle`, the stored bundle's digest.

Each publisher-built unit's entry in the version's signed `assets.json` carries that same `publisher`. A consumer verifies the unit's provenance from the manifest alone:
- it reads the bundle at `content/sha256/<hex>` on `index`, and checks its bytes against `bundle`;
- it verifies the bundle against the archive digest, which may be one of several subjects, since one release's bundle attests all its archives;
- it checks that the bundle was made by the recorded run.

The registry signed the manifest only after it found that run to be a trusted publisher in force at the event's position, so a later change to the scope's trusted publishers does not reach back to the units already admitted.

`check` re-reads each publisher-built asset offline: the run is a trusted publisher in force at the event's position, and the stored bundle carries a transparency-log entry, names the archive among its subjects and was made by that run. Units a registry bake compiles for an authored version are recorded by `admit-assets` from the proposals `push-units` writes, with builder `registry` and the bake run as `run`, as for an adopted Loaf. A consumer selects a unit by its identity as [selecting-units.md](selecting-units.md) describes.

## Yanking

Only the publisher yanks an authored version. RFC 125 requires a publisher-originated change to be authorized by an identity the scope permits, with that authorization recorded in the event. The publisher's trusted workflow writes a request, attests it, and attaches both to a release; the attesting run is the trusted publisher's workflow at a ref it accepts, so a publisher whose `ref` is a tag pattern runs it at a tag. The `admit-yank` workflow takes the release's request and bundle and runs `loaves-pub admit-yank SCOPE/NAME VERSION --request FILE --bundle FILE --attestation-url URL`.

A request is a JSON object, as `oven yank` writes it:

```json
{"action":"yank","package":"<scope>/<name>","reason":"panics on empty input, use 0.4.1","version":"0.4.0"}
```

`action` is `yank` or `unyank`, and a `yank` gives a non-empty `reason`, the text a consumer reads. Other members are not read. `admit-yank`:

1. Refuses a request for another version, a yank of a yanked version and an unyank of one that is not yanked.
2. Verifies the bundle against the request with `gh attestation verify`, as for a publication.
3. Stores the request and the bundle under `content/`, and appends the event the request asks for: `reason`; `request`, the stored request's digest; `publisher`, the verified run with `bundle`; and `attestation`, the attestation page.

`check` re-reads it offline: the stored request names this version, this action and the event's `reason`, and a trusted publisher in force at the event's position attested it. A `yank` or `unyank` of an authored version without such a request does not fold. The registry itself speaks about an authored version through an `advisory`.

## The index line

An authored version's index line has the fields of an adopted line that apply to it:

| field | value |
|---|---|
| `name`, `vers` | the subject |
| `cksum` | the source Loaf digest |
| `deps` | the manifest's `[dependencies]`, each with `name`, `loaf` or `crate`, `req`, `features`, `default-features` and `optional` |
| `facets` | the `publish` event's `facets` |
| `features` | the manifest's `[features]` |
| `requires` | the toolchain ranges the manifest declares: `incan` from `[project]` `requires-incan`, when it has one |
| `facts` | empty: an authored Loaf has no build facts |
| `manifest` | `<scope>/<name>/<version>/loaf.toml` |
| `publisher` | the verified identity |
| `yanked`, `advisories`, `assets` | as for an adopted line |

## Statements and serving

`sign` signs `index/<scope>/<name>` as a statement of kind `index`, and each `loaf.toml` and `assets.json` under `<scope>/` as kind `manifest`, with the path-bound preimage of [signing.md](signing.md). The site serves every authored scope's directory beside `crates-io/`.
