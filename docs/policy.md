# The registry's published policy

RFC 125 leaves four things to a registry's published policy: which scopes beyond its own it reserves, which of them hold adopted Loaves and which take authored ones, how old a release must be before it is adopted, and which toolchains it supports. [`src/policy.incn`](../src/policy.incn) holds them, and `catalog/policy.comic` on the `index` branch publishes them as one `Policy` record of the registry contract, so a reader gets the policy from the same checkpoint as everything else.

## Reserved scopes

A scope is the first part of a package name. A reserved scope can't be claimed by a community publisher, and a publish to one is refused from any identity not authorized for it.

| scope | what it holds |
|---|---|
| `c` | C libraries adopted from an upstream release |
| `crates-io` | packages adopted from crates.io |
| `encero` | reserved for the project |
| `encero-systems` | reserved for the project |
| `incan` | native packages the project provides |
| `oven` | reserved for the toolchain |
| `std` | reserved for the toolchain |

## Adoption scopes

`c` and `crates-io` are adoption scopes: the registry adopts their Loaves from an upstream release rather than taking them from a publisher, so no single publisher stands behind the scope. A `c` Loaf so far is a Clove derived from the C library an adopted crate vendors ([cloves.md](cloves.md)), so its upstream is that crate. A consumer refuses a publisher-wide trust entry for an adoption scope (RFC 117, "Compile-time code trust"); trust in an adopted Loaf is per version.

## Authored scopes

`encero`, `encero-systems`, `incan`, `oven` and `std` are authored scopes (`authored_scopes` in `catalog/policy.comic`): the reserved scopes that are not adoption scopes. One opens for authored publication once the registry records a trusted publisher for it, and then takes publications only from a trusted publisher in force ([authored-loaves.md](authored-loaves.md)).

## Release-age floor and selection hazards

A crates.io version enters adoption only once it is 72 hours old (`release_age_floor_hours` in `catalog/policy.comic`), by the `pubtime` its index line records; a consumer filling a miss locally applies the same floor. Two signals hold a version back even past the floor: a patch release that depends, normally or to build, on a package its previous patch release did not, and a yank burst, three or more of the crate's five newest versions yanked. Automatic selection passes over a version any rule holds back and names the reason; a version adopted by name is refused for it unless the adoption accepts the hazards ([src/intake.incn](../src/intake.incn)).

## Supported toolchains

An asset is kept while its toolchain is supported, and its record names that toolchain as `incan@<commit>`. Once a toolchain leaves this list, the bytes of its assets may be removed by a signed `retire` event; a removed asset is an ordinary miss, and the consumer bakes from source. Nothing is removed because of age or total size.

The supported set is `incan@0cb030e9c6d9817c620e481854e7d6f6440fd9d6`, the 0.6.0-dev.8 bundles. The release the tool itself is built with does not change it.

## Registry builder

The units the registry compiles itself, with builder `Registry`, come from one workflow run at one ref: `.github/workflows/bake.yml` in `encero-systems/loaves.pub` on `refs/heads/main` (`registry_builder` in `catalog/policy.comic`: its `repository`, `workflow` and `ref`; the file carries a statement of kind `policy`, [signing.md](signing.md)). `admit-assets` admits a unit only when the run's Sigstore bundle verifies its archive under that workflow identity. It then records the run on the asset's builder, with the bundle stored under `content/`. A consumer pins this identity in its own configuration, beside the registry's signing key, and verifies a registry-built unit's provenance against it ([selecting-units.md](selecting-units.md)). Units admitted before runs were recorded carry none.
