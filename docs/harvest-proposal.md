# Harvest proposal

A harvest proposal is what a harvest emits and what `loaves-pub add-fact` admits: one bound fact record for one crates.io package version, observed under one exact selection, with the evidence that observation left behind. `loaves-pub record-fact --propose` writes one for each binding it records, and the `record-facts` workflow collects them; `loaves-pub admit-drop` admits a directory of them.

Harvest is observation. Admitting the proposal is declaration. The two are kept apart so that what a build script happened to answer on one machine never becomes a registry fact without a reviewable step in between.

## Shape

A proposal is `proposal.comic`, one COMIC `HarvestProposal` of the registry contract, beside any committed generated inputs it names. It mirrors the rendered record — `project`, `source`, one `fact` — and adds `evidence` and the `graph` the evidence names:

| field | meaning |
|---|---|
| `project` | `name` and `version` of the crates.io package version |
| `source` | `registry`, the crates.io index (`https://github.com/rust-lang/crates.io-index`), and `checksum`, the `sha256:` digest of the published `.crate` archive |
| `fact` | one bound fact: its `binding` (`toolchain`, `target`, `profile`, `features`), `cfg`, `out`, `environment`, `link`, `tool` and `harvested_from`, the keys of [external-source-record.md](external-source-record.md) |
| `evidence` | how the fact was observed (below) |
| `graph` | the resolution the binding's feature set came from, one `ResolutionGraph`, when `evidence.graph` names one |
| `notes` | the record's header text, used when admitting the proposal also publishes the record |

`evidence` is a closed model, recorded on the `fact` event as the proposal states it:

| field | meaning |
|---|---|
| `method` | how the fact was observed; `record-fact` states `registry build-script run` |
| `receipt` | the observation's receipt, a `sha256:` identity, which admission records as the fact's `harvested_from` |
| `host` | the machine the script ran on |
| `domain`, `graph` | how the binding's feature set was reached (below) |
| `hazards` | ambient state under which the script's answers are not a stable toolchain's; empty |
| `rustc_identity`, `cargo_version`, `cargo_lock_digest`, `cargo_manifest_digest` | the compiler identity and the Cargo version, lockfile digest and manifest digest a capture that ran Cargo recorded |
| `sandbox` | how the build script was confined |
| `compiler_probes` | compiles the script ran that produced no archived object, kept as evidence |

`evidence.hazards` names ambient state under which a build script's answers are not a stable toolchain's: `RUSTC_BOOTSTRAP` in the script's environment, or a nightly `rustc` compiling the units. The harvest records them, admission refuses a proposal that names any, and an empty list is the stated absence. Provenance that changes no answer is not a hazard and does not belong in the list; it has fields of its own.

`evidence.domain` and `evidence.graph` say how the binding's feature set was reached, so a resolver can reproduce it from the fact alone. `domain` is `Host` or `Target`: the domain the unit was compiled in. `graph` is the `sha256:` identity of the resolution it came from, and the proposal carries that graph as its `graph`: a `ResolutionGraph` holding `roots` (the resolution's root requests, each `name`, `loaf`, `req`, `features`, `default_features`, `optional` and `target` when conditional, in the index line's spelling), and the `target` and `host` triples. The identity is the SHA-256 of the graph's one COMIC document. `evidence.host` is the machine the script ran on, and the graph's `host` is the resolution's: a Windows resolution recorded on macOS names `x86_64-pc-windows-msvc` in its graph and `aarch64-apple-darwin` as its evidence host. The two fields come together or not at all; they are evidence rather than fact keys because no compilation observes them.

Exactly one `fact` per proposal, and `cfg` is always stated — an empty list is the stated absence. A proposal is admitted or refused whole: everything it can be refused for is decided before anything is appended, because the log is append-only and a publish written for a proposal that then refuses can never be retracted. `out` paths are relative to the proposal file; admission copies the named files under `crates-io/<name>/<version>/out/` and refuses a file that would overwrite a committed input with different bytes. A drop holds one directory per proposal, conventionally `<name>-<version>-<profile>/`, with `proposal.comic` beside `out/…`, and one `refusals-<profile>.comic` (a `BakeRefusals`: each `package`, `version` and `reason`) per capture for what the harvest declined to propose; the proposal, not its directory's name, is the authority. The rendered `loaf.toml` stays the consumer's format.

## What admission checks

- `source.registry` is the crates.io index; this registry adopts no other upstream.
- The package version has a `publish` event, or `--publish [--notes FILE]` creates it from the proposal's name, version and checksum, with `--notes` or else the proposal's `notes` as the record's header; either way the proposal's checksum equals the record's.
- `evidence.hazards` is empty.
- The binding is not yet present, or is present with an identical fact (the proposal is then a no-op).
- `cfg` and `features` are sorted and unique; every `out` file exists and matches its digest.
- `evidence.receipt`, when present, becomes the record's `harvested_from` and must be a `sha256:` identity.
- `evidence.domain` and `evidence.graph` come together or not at all; the proposal's `graph` is the graph its identity names and is in shape. Admission commits it once as `graphs/<hex>.comic`, and `check` refuses a committed graph no fact names.

## What a harvest must not do

A harvest that ran with ambient state a stable publisher never has — `RUSTC_BOOTSTRAP`, a nightly compiler, host tooling leaking into probes — is not a fact of the toolchain. `proc-macro2` emits `proc_macro_span` only under such state; the record for it does not carry that answer. The harvest records what it ran under in `evidence.hazards`, and admission refuses a proposal that names any. A script whose `rustc-env` values the capture cannot prove unread is refused by the harvest itself (`environment-observed`), not proposed; such a crate keeps a hand-made record until the typed-constant question (incan#1666) is settled.
