#!/usr/bin/env sh
# Test loaves-pub, build it with an installed Incan toolchain and place the binary at target/loaves-pub, one stable
# location CI and the index branch's workflow can call without knowing Oven's output layout.
#
# `INCAN` selects the toolchain's `incan`; the one on PATH when unset. INCAN_HOME names its installation and
# INCAN_STDLIB the standard library sources of that release.
set -eu
cd "$(dirname "$0")"
export INCAN_NO_BANNER=1
INCAN="${INCAN:-incan}"
# JSON is another system's format here, never the registry's. The tool reads it only where one arrives: crates.io's
# index and a crate's Cargo VCS file (src/cratesio.incn), Sigstore bundles (src/sigstore.incn) and OCI manifests
# (src/oci.incn). It writes it only as the OCI manifests it pushes to a registry (src/oci.incn). Every record it
# publishes or keeps is COMIC, and so is every record of Oven's it reads (src/oven_records.incn).
readers="$(grep -l -E 'std\.(serde\.)?json|from std\.serde import json|JsonValue' src/*.incn tests/*.incn \
  | grep -v -x -E 'src/(cratesio|sigstore|oci)\.incn' || true)"
if [ -n "$readers" ]; then
  printf 'build.sh: only the three boundary modules read JSON; refused: %s\n' "$(echo $readers)" >&2
  exit 1
fi
writers="$(grep -l -E 'to_json\(|Serialize|@derive\([^)]*json' src/*.incn tests/*.incn | grep -v -x 'src/oci.incn' || true)"
if [ -n "$writers" ]; then
  printf 'build.sh: only src/oci.incn writes JSON, the OCI manifests it pushes; refused: %s\n' "$(echo $writers)" >&2
  exit 1
fi
for tests in tests/test_*.incn; do
  "$INCAN" test "$tests"
done
"$INCAN" build src/main.incn --profile release
binary=target/incan/release/bin/loaves_pub
[ -x "$binary" ] || {
  printf 'build.sh: the build left no executable at %s\n' "$binary" >&2
  exit 1
}
# Replace the file rather than write into it: on macOS a running process whose executable is rewritten in place is
# killed (its code signature no longer matches), so an admission running target/loaves-pub would die mid-write.
rm -f target/loaves-pub
cp "$binary" target/loaves-pub
printf 'built target/loaves-pub\n'
