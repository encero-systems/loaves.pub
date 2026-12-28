# C toolchain release

The C toolchain release is what RFC 159 compiles every Clove (C-library Loaf) with: one Clang build per build host, made from one pinned LLVM source release, plus the platform files for each target. `bake/c-toolchain/release.comic` names the release; a C unit's identity names the release, not the host that compiled it, because the reproduction gate below proves every host compiles the same input to the same bytes.

## `bake/c-toolchain/release.comic`

One `CToolchainRelease` of the registry contract:

| field | meaning |
|---|---|
| `llvm` | the LLVM release every Clang build is made from |
| `llvm_source_sha256` | digest of `llvm-project-<llvm>.src.tar.xz` as LLVM publishes it |
| `clang` | build host triple → that host's Clang build |
| `sysroots` | target triple → that target's sysroot |

Each build and sysroot is an `ImageRef`, named by `repository` (relative to `ghcr.io/encero-systems/loaves.pub/`), `tag` and `digest`, the digest of its OCI manifest. Consumers pull by digest; the tag is for people. Every artifact can be pulled without signing in.

## `bake/c-toolchain/linux-images.comic`

One `LinuxImages`, whose `images` map each Linux triple to the PyPA `manylinux_2_28` image (AlmaLinux 8, glibc 2.28), by digest, that the triple's sysroot and its host's Clang build are made in. PyPA also keeps each image under a dated tag; the pinned images are `2026.10.16-1`.

The workflows read both pins with `loaves-pub pin FILE PATH`: `PATH` is a field, or a map's key after a dot (`images.<triple>`, `clang.<host>`), and a map alone prints its sorted keys; an `ImageRef` prints as `repository@digest`, and one of its fields after another dot (`.repository`, `.tag`, `.digest`).

## Clang builds: `toolchain/clang:<llvm>-<host>-<12 hex>`

Built by `.github/workflows/c-toolchain.yml` on each build host from the pinned source with one configuration:

- projects `clang` and `lld`; backends `X86` and `AArch64`; release build without assertions;
- no optional host libraries (zlib, zstd, libxml2, libedit), tests, examples, benchmarks or docs;
- on Linux, built inside the host's pinned `manylinux_2_28` image with its GCC toolset and the C++ standard library linked statically, so the build runs on any host with glibc 2.28 or newer; deployment target macOS 13.0 on Apple hosts; on Windows, built with MSVC against the static C runtime (`MultiThreaded`);
- distribution components `clang`, `clang-resource-headers`, `lld`, `llvm-ar`, `llvm-ranlib`, `llvm-nm`, `llvm-objcopy`, `llvm-strip`, `llvm-objdump`, `llvm-readobj`.

The artifact is one deterministic `clang-<llvm>-<host>.tar.gz` (sorted entries, zero mtimes and owners) holding `clang-<llvm>-<host>/bin`, `lib` and `include`, with the annotations `dev.incan.c-toolchain.llvm`, `.llvm-source-sha256`, `.host`, `.commit` and, for a Linux build, `.image`.

| host | runner |
|---|---|
| `x86_64-unknown-linux-gnu` | `ubuntu-latest`, in the image |
| `aarch64-unknown-linux-gnu` | `ubuntu-24.04-arm`, in the image |
| `aarch64-apple-darwin` | `macos-latest` |
| `x86_64-pc-windows-msvc` | `windows-latest` |

The workflow runs on dispatch for the hosts named in `hosts`. Before a Linux build is pushed, it runs in its image and the workflow refuses it if any tool needs a glibc symbol newer than 2.28 or a shared C++ runtime. The tag's hex is the start of the archive digest, so a build never replaces another; the Apple and Windows builds were pushed before tags carried it and are named `<llvm>-<host>`.

## Linux sysroots: `toolchain/c-sysroot:glibc-2.28-<target>-<12 hex>`

Built on dispatch by `.github/workflows/c-sysroot.yml` from the target's pinned `manylinux_2_28` image. The sysroot holds the development files of the image's installed `glibc`, `glibc-devel`, `glibc-headers`, `kernel-headers`, `libxcrypt`, `libxcrypt-devel`, `libgcc`, `libstdc++` and `libstdc++-devel` packages, as `rpm -ql` lists them, plus GCC's startup objects and libgcc archives (`crtbegin*.o`, `crtend*.o`, `libgcc.a`, `libgcc_eh.a`, `libgcc_s.so`) under `usr/lib/gcc/<triple>/<version>`. The C++ runtime is the image's `libstdc++.so.6`, with the headers of the same GCC under `usr/include/c++/<version>` and its link files (`libstdc++.so`, `libstdc++fs.a`) beside GCC's startup objects. The x86_64 `libstdc++-devel` package holds no `libstdc++.so` link, so the workflow adds the relative link the aarch64 package holds. Every file lives under `usr/`; `lib64` and `lib` link to `usr/lib64` and `usr/lib`, and every link is relative.

The tag's hex is the start of the archive digest, so a tag that exists already holds the archive, and the workflow keeps it. The artifact holds the deterministic archive, a record and `files.tsv` (path and digest of every file). The record is one COMIC `CSysroot`, written by `loaves-pub sysroot-record` and pushed as `application/vnd.incan.c-sysroot.record+comic`: `target`, `glibc`, `image` (the image digest), `archive` (the archive digest), `os` (the image's `/etc/os-release`, verbatim) and `packages`, each installed package's `name`, `version` and `arch`. Before a sysroot is pushed, a C program using threads and libm, and a C++ object linked by the C driver with `-lstdc++`, are linked against it with Clang and lld and run inside the image.

The kernel headers hold names that differ only in case (`xt_MARK.h` and `xt_mark.h`); a sysroot is extracted onto a case-sensitive file system.

## Platform files for Apple and Windows targets

The Apple and Windows SDKs cannot be redistributed, so their units are compiled on managed Builders that hold them. The release pins the target spellings and flags that keep those objects independent of the compiling host:

| target | spelling and flags | without them |
|---|---|---|
| Apple | an explicit deployment target, `--target=arm64-apple-macos13.0` | an Apple host writes its own OS version into the object's build-version command |
| Windows (MSVC) | `-mno-incremental-linker-compatible` (`/Brepro` for `clang-cl`) | the COFF header carries the compile time |

## Reproduction gate

`.github/workflows/c-reproduction.yml` runs on every pull request that changes `bake/c-toolchain/` or the workflow, and on dispatch. It runs on every build host `release.comic` names, with that host's Clang build:

1. It compiles one freestanding unit for every target in the table above and both Linux targets, with the pinned spellings and flags (`freestanding.tsv`).
2. On every host that can hold the Linux sysroots (Linux and Apple hosts), it compiles each library of `bake/c-toolchain/corpus.tsv` for every Linux target against the target's sysroot with `-O2 -fPIC`, paths relative to the source root and `-ffile-prefix-map` of the source root, and archives the objects in sorted order with `llvm-ar rcsD` (`archives.tsv`, with every object in `objects.tsv`).
3. On the Apple host, it also compiles the corpus for `arm64-apple-macos13.0` against the runner's Xcode SDK. That build is reported, not compared.

The gate passes only if every host that wrote `freestanding.tsv` or `archives.tsv` wrote the same bytes, and at least two hosts wrote each.

`corpus.tsv` columns: `name`, `version`, `url` and `sha256` of the upstream source release, `sources` (globs relative to the source root), `include` (directories) and `defines`, the last three separated by spaces.

| library | version |
|---|---|
| zstd | 1.5.7 |
| zlib | 1.3.1 |
| bzip2 | 1.0.8 |
