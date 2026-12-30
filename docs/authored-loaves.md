# Authored Loaves

An authored Loaf is a package its publisher writes, packages and signs, published under a scope the registry has opened for authored publication ([RFC 125](https://github.com/encero-systems/incan/blob/main/workspaces/docs-site/docs/RFCs/125_incan_pub_loaf_registry_and_baked_asset_distribution.md), "Publishing a Loaf" and "Source Loaves"). An adoption scope (`c`, `crates-io`; [policy.md](policy.md)) never takes an authored publication, and an authored scope never takes an adoption.

## Names and paths

| item | form |
|---|---|
| package name | `<scope>/<name>`; scope and name each match `[a-z0-9][a-z0-9-]*` and are at most 64 characters |
| version | SemVer, published once and never replaced |
| index file | `index/<scope>/<name>`, one record per version |
| manifests | `<scope>/<name>/<version>/loaf.toml`, the publisher's manifest byte for byte, and `<scope>/<name>/<version>/assets.comic` beside it |
| source Loaf archive | `ghcr.io/encero-systems/loaves.pub/<scope>/<name>`, tag `<version>` with `+` written `_` |
| baked units | the same repository, tag `<version>-<12 hex of the binding>`, as for adopted Loaves |
| publisher evidence | the publisher's Sigstore bundles and yank requests, stored at `content/sha256/<hex>` on the `index` branch |

A scope is open for authored publication while a trusted publisher is in force for it. Only reserved scopes ([policy.md](policy.md)) open while the registry has no community accounts.

## Events

| event | subject | meaning | admission |
|---|---|---|---|
| `trusted-publisher` | the scope | adds or removes one identity allowed to publish under the scope | the scope is reserved and is not an adoption scope; an `add` names an identity not already in force, and a `remove` names one that is |
| `publish` | `<scope>/<name>@<version>` | the source Loaf exists, signed by a trusted publisher | see [Admitting a publication](#admitting-a-publication) |
| `asset` | `<scope>/<name>@<version>` | a baked unit for one binding is available | as for an adopted Loaf ([external-source-record.md](external-source-record.md)); a unit built by `Publisher` rests on the publisher's attestation, see [Units a publisher bakes](#units-a-publisher-bakes) |
| `yank`, `unyank` | `<scope>/<name>@<version>` | the version is skipped by new resolutions, or no longer | the publisher's attested request; see [Yanking](#yanking) |
| `advisory` | `<scope>/<name>@<version>` | governance | as for an adopted Loaf |

A `trusted-publisher` event is one `TrustedPublisherEvent`:

| field | meaning |
|---|---|
| `header` | as for every event; its `subject` names the scope |
| `action` | `Add` or `Remove` |
| `provider` | `github-actions` |
| `issuer` | GitHub's token issuer, `https://token.actions.githubusercontent.com` |
| `repository` | the publisher's repository, `<owner>/<name>` |
| `workflow` | the workflow file under `.github/workflows/` |
| `ref` | a full ref name such as `refs/tags/v1.0.0`, or a prefix of one ending in `*`, such as `refs/tags/v*` |

An identity is in force from its `Add` until a `Remove` with the same `repository`, `workflow` and `ref`. Every event is a file of the form [external-source-record.md](external-source-record.md) describes, and the signed audit feed states it ([signing.md](signing.md)).

An authored `publish` event is one `AuthoredPublishEvent`:

| field | meaning |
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
3. Requires `loaf.toml` at the archive's root, with `[project]` `name` equal to `<scope>/<name>` and `version` equal to the subject's, and no `path` or Git dependency. Beside it the archive carries a license file and a README, each at its root (a name that starts with `license`, `licence`, `copying` or `unlicense`, or with `readme`, in any case) or at the path the manifest names as `license-file` or `readme`, and `oven.lock`, the lock of its own resolved closure (RFC 125, "Source Loaves"). `oven publish` refuses the same before it packs.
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

A publisher may bake units of its own version and publish them beside the source Loaf, at publication or later, from the same kind of release: the asset archives, the closure result of the bake that compiled them, and one Sigstore bundle whose subjects name every archive and the closure result (and the source Loaf, when both arrive together). The `admit-publication` workflow takes the asset names as a pattern, `assets`, and the closure result's asset name, `closure`, and runs `loaves-pub admit-publisher-assets SCOPE/NAME VERSION --assets DIR --bundle FILE --attestation-url URL --closure FILE --closure-bundle FILE`, with the closure result of the bake and its bundle, after the source Loaf when the release carries one; a release that only adds units names no `archive`.

An asset archive is written with the rules of a source Loaf archive and holds nothing but:

| member | content |
|---|---|
| `artifact.comic` | what the unit says about itself: Oven's record of the unit, as its store entry holds it |
| `payload` | the unit's library |
| `artifacts/…` | the unit's other files, at their paths in its store entry |

`artifact.comic` is one `ClosureUnit` of the registry contract. The registry reads:

| field | value |
|---|---|
| `loaf`, `version` | the published version: `<scope>/<name>` and its version |
| `checksum` | the digest of the published source Loaf the unit was baked from |
| `unit`, `entry` | the unit's identity (RFC 124), the same `sha256:` identity in both |
| `payload_digest` | the `sha256:` digest of `payload` |
| `target`, `profile`, `features` | the unit's part of the binding: the target triple, `debug` or `release`, and the sorted feature list |
| `refusal` | absent: a unit Oven refused is no unit to publish |

The rest of the binding and the compiler come from the result of the bake, `closure.comic`, one `ClosureResult`, which the publisher's workflow attests like the archives. Its `toolchain` names the exact Rust compiler as `rustc` and the compiler that baked the units as `compiler`, a 64-digit fingerprint, and its `units` list every unit it compiled. A unit is admitted only if that list holds it exactly as its own `artifact.comic` states it.

`admit-publisher-assets`:

1. Verifies the closure result against its bundle with `gh attestation verify`, then reads every archive and checks the above against the publication and the closure result, so a unit baked from another source Loaf, for another version, or by another bake is refused.
2. Skips a unit the version already has in the same archive, and refuses another archive for it: one unit identity names one archive.
3. Verifies the bundle against each new archive with `gh attestation verify`, as for the source Loaf.
4. Stores the bundle under `content/`.
5. Appends one `asset` event per unit, at the location its push will give it (the version's repository, under the binding's tag): `attestation` the attestation page, `toolchain` the compiler that baked it, `compiler@` and the closure result's fingerprint, and builder `Publisher`, carrying the verified run as `run` (`identity`, `issuer`, `repository`, `workflow`, `ref`, `commit`) and `bundle`, the stored bundle's digest.

It pushes nothing. `check` then runs on the log with these events, and only when it passes does `loaves-pub push-publisher-assets SCOPE/NAME VERSION --assets DIR --work DIR` push the archives the log records for the version to its repository, under each binding's tag, and pull each back without credentials; a file the log does not record there is refused before anything is pushed. `index` is pushed after that, so a unit the registry refuses never reaches its repository, and the index never names a unit that cannot be pulled. A push repeated after a run that stopped short finds the unit its tag already lists and writes nothing.

Each publisher-built unit's entry in the version's signed `assets.comic` carries that same builder. A consumer verifies the unit's provenance from the manifest alone:
- it reads the bundle at `content/sha256/<hex>` on `index`, and checks its bytes against `bundle`;
- it verifies the bundle against the archive digest, which may be one of several subjects, since one release's bundle attests all its archives;
- it checks that the bundle was made by the recorded run.

The registry signed the manifest only after it found that run to be a trusted publisher in force at the event's position, so a later change to the scope's trusted publishers does not reach back to the units already admitted.

`check` re-reads each publisher-built asset offline: the run is a trusted publisher in force at the event's position, and the stored bundle carries a transparency-log entry, names the archive among its subjects and was made by that run. Units a registry bake compiles for an authored version are recorded by `admit-assets` from the proposals `push-units` writes, with builder `Registry` carrying the bake run, as for an adopted Loaf. A consumer selects a unit by its identity as [selecting-units.md](selecting-units.md) describes.

## Yanking

Only the publisher yanks an authored version. RFC 125 requires a publisher-originated change to be authorized by an identity the scope permits, with that authorization recorded in the event. The publisher's trusted workflow writes a request, attests it, and attaches both to a release; the attesting run is the trusted publisher's workflow at a ref it accepts, so a publisher whose `ref` is a tag pattern runs it at a tag. The `admit-yank` workflow takes the release's request and bundle and runs `loaves-pub admit-yank SCOPE/NAME VERSION --request FILE --bundle FILE --attestation-url URL`.

A request is one COMIC `YankRequest` of the registry contract:

| field | meaning |
|---|---|
| `action` | `Yank` or `Unyank` |
| `package` | `<scope>/<name>` |
| `version` | the version |
| `reason` | the text a consumer reads; a `Yank` gives a non-empty one |

`admit-yank`:

1. Refuses a request for another version, a yank of a yanked version and an unyank of one that is not yanked.
2. Verifies the bundle against the request with `gh attestation verify`, as for a publication.
3. Stores the request and the bundle under `content/`, and appends the event the request asks for: `reason`, and `request`, which holds the stored request's digest as `request`, the verified run with `bundle` as `publisher`, and the attestation page as `attestation`.

`check` re-reads it offline: the stored request names this version, this action and the event's `reason`, and a trusted publisher in force at the event's position attested it. A `yank` or `unyank` of an authored version without such a request does not fold. The registry itself speaks about an authored version through an `advisory`.

## The index line

An authored version's index line is an `IndexVersion` record with the fields of an adopted line that apply to it:

| field | value |
|---|---|
| `name`, `version` | the subject |
| `cksum` | the source Loaf digest |
| `deps` | the manifest's `[dependencies]`, each with `name`, `loaf`, `req`, `features`, `default_features`, `optional` and `target` when conditional; a `path`, Git or `crate` dependency is refused: a consumer resolves registry Loaves only, and a crates.io crate is named by the Loaf adopted from it |
| `facets` | the `publish` event's `facets` |
| `features` | the manifest's `[features]` |
| `requires` | the toolchain ranges the manifest declares, when it has `[project]` `requires-incan`: `compiler` and `oven` both take that range, since one toolchain release is the compiler and Oven together |
| `facts` | empty: an authored Loaf has no build facts |
| `manifest` | `<scope>/<name>/<version>/loaf.toml` |
| `publisher` | the verified identity |
| `yanked`, `advisories`, `assets` | as for an adopted line |

It has no `rust_facet`, `adopted` or `clove`.

## Statements and serving

`sign` signs `index/<scope>/<name>` as a statement of kind `index`, and each `loaf.toml` and `assets.comic` under `<scope>/` as kind `manifest`, with the path-bound preimage of [signing.md](signing.md). The site serves every authored scope's directory beside `crates-io/`.
