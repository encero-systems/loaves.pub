Sigstore's own formats, as GitHub's build-provenance attestation and `gh attestation verify --format json` write them, without their cryptography, which `gh attestation verify` checks at admission. A test fills each `@NAME@` and encodes the filled statement as the bundle's `@PAYLOAD@`. `src/sigstore.incn` reads them.

| file | what it is |
|---|---|
| `statement.template` | an in-toto statement of SLSA build provenance for two archives, `@SUBJECT@` and `@OTHER@` (hex digests), made by `@WORKFLOW@` of `@REPOSITORY@` at `@REF@` on `@COMMIT@` |
| `bundle.template` | a Sigstore bundle with one transparency-log entry, carrying the statement in a DSSE envelope |
| `bundle-unlogged.template` | the same bundle with no transparency-log entry, as GitHub's own instance attests a private repository's build |
| `verify-report.template` | the report of one verified attestation whose certificate names `@IDENTITY@` at `@COMMIT@` |
