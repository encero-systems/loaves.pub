# crates-io/ctutils

The crates.io package [ctutils](https://crates.io/crates/ctutils), adopted by [loaves.pub](https://loaves.pub) as Loaves. Constant-time utility library with selection and equality testing support targeting cryptographic
applications. Supports `const fn` where appropriate. Built on the `cmov` crate which provides
architecture-specific predication intrinsics. Heavily inspired by the `subtle` crate.

| Version | Adopted | License | Build facts | Compiled units | |
|---|---|---|---|---|---|
| [0.4.8](0.4.8/loaf.toml) | 2026-11-25 | Apache-2.0 OR MIT | 0 | 0 |  |
| [0.4.3](0.4.3/loaf.toml) | 2026-10-07 | Apache-2.0 OR MIT | 0 | 16 | [units](0.4.3/assets.comic) |

Each version's Loaf carries the package's own LICENSE and README, or ones loaves.pub wrote where the package shipped none. Source archives and compiled units are on the GitHub Container Registry as `ghcr.io/encero-systems/loaves.pub/crates-io/ctutils`; a client verifies them against this index: the archive by the `cksum` of its version's record in [index/crates-io/ctutils](../../index/crates-io/ctutils), the units by each version's `assets.comic`.

<!-- Projection of the loaves.pub event log; regenerate with `loaves-pub build`, never edit. -->
