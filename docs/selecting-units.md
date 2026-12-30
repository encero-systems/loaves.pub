# Selecting a unit

A consumer that knows the exact unit it needs asks the registry for the prebuilt copy of that unit. RFC 125's provider surface answers "compiled unit by unit identity" with the asset carrying exactly that RFC 124 identity, or "not published". On loaves.pub the answer comes from reading the `index` branch's signed files and pulling from the GitHub Container Registry without credentials; no live service is involved. The same steps work against a mirror, which is any endpoint serving the same signed files ([signing.md](signing.md)).

## What the consumer brings

| input | from |
|---|---|
| the Loaf, `<scope>/<name>`, its version and, for an adopted Loaf, its revision | the lock |
| the unit identity, `sha256:` and 64 hex digits | the consumer's own RFC 124 computation for the unit it is about to build |

The binding (toolchain, target, profile and features) is part of the unit identity, so the identity alone selects the unit. The binding is listed beside each asset so that a client can see what a version offers before it chooses.

## Steps

1. Read the version's asset manifest and verify it against its signed `manifest` statement ([signing.md](signing.md)):
   - for an authored Loaf, `<scope>/<name>/<version>/assets.comic`;
   - for an adopted Loaf, `crates-io/<name>/<version>/assets.comic` for the highest revision, and `crates-io/<name>/<version>/r<N>/assets.comic` for a superseded revision `N`.
   
   The manifest is one `AssetManifest` of the registry contract, whose `assets` are entries of the unit's `binding` beside its `asset` record. A version without `assets.comic` has no units: the answer is "not published".
2. Take the entry whose `asset.unit_identity` is the identity. None means "not published". Admission refuses a second archive for one identity, so there is at most one.
3. Check the entry's `asset` against the consumer's own policy before fetching anything:
   - `builder`: `Registry`, `Publisher` or `Local`;
   - `attestation`: the reference the builder gave;
   - `toolchain`: what baked it, in one of two spellings that are told apart by their prefix and never compared with each other. `incan@` and a 40-digit commit, on a unit the registry baked, is the commit the bake's toolchain was built from, which the registry pins and states itself. `compiler@` and 64 hex digits, on a unit a publisher baked, is the fingerprint Oven gave the compiler in that bake's closure result; it says which compiler the publisher's attested bake ran, and proves nothing about the source that compiler was built from.
   - on a unit built by `Publisher`, the builder carries the trusted publisher's verified run as `run` (`identity`, `issuer`, `repository`, `workflow`, `ref`, `commit`) and `bundle`, the digest of the Sigstore bundle that attests the archive. [authored-loaves.md](authored-loaves.md#units-a-publisher-bakes) says how a consumer verifies it.
   - on a unit built by `Registry`, the builder carries the registry's bake run in the same form, which must be the bake workflow `registry_builder` names in `catalog/policy.comic`. It is verified the same way. A unit admitted before runs were recorded has none.
4. Pull the archive by digest from `asset.location`. With `repository` written as `R` and `archive` as `D`:
   - get an anonymous pull token from `https://<registry>/token?service=<registry>&scope=repository:R:pull`;
   - fetch `https://<registry>/v2/R/blobs/D` with that token;
   - refuse the bytes unless their SHA-256 is `D`.
   
   `location.tag`, `<version>-<12 hex>`, lists every unit built under one binding. It helps with browsing, but it is not authority.
5. Read the archive with the rules of a source Loaf archive. Refuse it unless:
   - `artifact.comic`, one `ClosureUnit` of the registry contract, names the identity as its `entry` (an archive baked by a toolchain before 0.6.0-dev.17 holds `artifact.json` instead);
   - `payload` has the SHA-256 the entry's `payload` gives.
   
   Then install it: `payload` goes to the path that record names in `artifact`, and every file under `artifacts/` goes to its path in the unit's store entry.

## What the archive carries

The asset archive is the whole store entry of the unit: its library, sent once as `payload`, and the rest of the entry under `artifacts/`. That rest includes the compiler records sealed with the unit, such as its checked records, facts, graph and portable inputs. Selecting the unit therefore selects its records as well; the registry indexes nothing else for them. A set of records is admitted only together with its unit, and only with that unit's archive.

## Answers

| answer | when |
|---|---|
| the asset | an entry names the identity, its statement verifies, and the archive and payload have their digests |
| not published | the version has no `assets.comic`, or no entry names the identity; the consumer builds from the source Loaf the index line's `cksum` names |
| refused | a statement does not verify, or the archive or payload has other bytes; the consumer does not fall back silently |
