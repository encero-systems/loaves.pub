# Derived Cloves

A Clove is a C-library Loaf ([RFC 159](https://github.com/encero-systems/incan/blob/main/workspaces/docs-site/docs/RFCs/159_native_c_library_loaves_and_the_managed_linux_c_toolchain.md)): its `[c]` facet names the library, the headers it exposes and how Oven compiles it. The registry adopts Cloves under the adoption scope `c`. This page covers the one route defined so far: a Clove derived from the C library an adopted crates.io crate vendors (RFC 159, "Registry intake", rule 2). The crate is the Clove's only upstream. Nothing here claims that the vendored tree equals any upstream release of the library.

## What a Clove holds

A derived Clove's source Loaf is a function of three inputs: the crate's source Loaf (one adopted revision, by digest), the subtree of it that holds the library, and the `loaf.toml` declared at intake. The archive holds:

- every file under the subtree, unchanged, at its own path, so `vendor/lib/a.c` in the crate is `vendor/lib/a.c` in the Clove;
- `loaf.toml`, the declared manifest, at the root;
- a root `README.md` naming the crate revision and subtree it was derived from;
- a root `LICENSE` stating the manifest's SPDX expression and listing the subtree's own license texts: files directly under the subtree whose names start with `license`, `licence`, `copying` or `unlicense`.

The registry writes the README and LICENSE because RFC 125 requires both at every source Loaf's root. Each says that the registry wrote it. Neither is a compilation input. The archive is the deterministic tar of RFC 125, written by the same code as an adopted crate's.

The manifest holds `[project]` and `[c]` alone. `[project]` names `c/<name>` at the version and declares `license`. The registry refuses a manifest whose `[c]` names a path the archive lacks. It checks every `sources` and `public-headers` entry as a file and every `include` entry as a directory, wherever it appears in `[c]`. Oven owns the rest of the `[c]` grammar.

## The `adopt` event

`derive-clove` appends one `adopt` event about `c/<name>` at the version, a `CloveAdoptEvent`:

| field | value |
|---|---|
| `header` | as for every event ([external-source-record.md](external-source-record.md)) |
| `archive` | the Clove's source Loaf digest |
| `manifest` | the digest of `loaf.toml`, whose bytes are stored at `content/sha256/<hex>` |
| `revision` | `1`; a corrected revision is not defined yet |
| `tool` | `1`, the derivation's version: what the added files say and how the archive is put together |
| `derived_from` | `loaf` (the crate, `crates-io/<name>`), `version`, `revision` (the crate adoption's), `cksum` (that revision's source Loaf digest) and `subtree` |

The fold refuses another `revision` or `tool`, a `derived_from` that names a crate revision the log does not hold or holds with another digest, a manifest that fails the checks above, and a second `adopt` of one version. A Clove takes no other event kind yet; a yank or an advisory waits until one is needed.

## The index line

`index/c/<name>` holds one `IndexVersion` record per version:

| field | value |
|---|---|
| `name`, `version` | `c/<name>`, the version |
| `cksum` | the source Loaf digest |
| `deps`, `features`, `facts` | empty |
| `facets` | `["c"]` |
| `clove` | `revision` and `derived_from`, the event's |
| `manifest` | `c/<name>/<version>/loaf.toml` |
| `publisher` | the event's actor |
| `yanked`, `advisories`, `assets` | `false`, `0`, `0` |

It has no `rust_facet`, `adopted` or `requires`. `clove.derived_from` is the record of provenance RFC 159 asks for.

## Checking and serving

`check --blobs DIR` derives every Clove again from the crate's archive in the blob store, and refuses one whose digest differs from the event's or whose archive the store lacks. `push-source c/<name> VERSION --blobs DIR` pushes the archive to `ghcr.io/encero-systems/loaves.pub/c/<name>:<version>`. When the store lacks it, the archive is derived again from the crate's archive, which must then be in the store. The `publish-sources` workflow takes `c/<name>@<version>` among its pairs. Name the crate's own pair before it, so that the crate's archive is rebuilt into the store first.

Clove assets, the compiled units of a configuration, are not defined here yet: they need the RFC 125 asset manifest for a `c` unit and the consumer path that checks one. Until then a consumer compiles a Clove from its source.
