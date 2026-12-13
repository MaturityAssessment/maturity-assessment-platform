# Isolated mutation evidence

`runner.py` is the exact driver executed for the final nine mutations. Only the isolated source and compiled output under `/tmp/scoring-mutations/backend` were changed. Each mutation was applied alone, required an assertion failure (not a compilation or runtime error), and was restored before the next case. `results.json` records source fingerprints, exact commands, detector assertions and restoration.

To reproduce in this checkout, prepare the same isolated tree, then run the driver. This replaces files in the named temporary scoring tree and refreshes the evidence logs; it does not edit the checkout's scoring source.

```bash
mkdir -p /tmp/scoring-mutations/backend /tmp/scoring-mutations/docs/scoring-correctness
cp -a backend/src backend/pom.xml backend/mvnw backend/.mvn /tmp/scoring-mutations/backend/
cp -a docs/scoring-correctness/reference /tmp/scoring-mutations/docs/scoring-correctness/
python3 docs/scoring-correctness/artifacts/mutations/runner.py
```

The nine-mutant baseline and restored check executed 1,244 invocations. One further test then added a real valid multiple-selection example whose exact score is below 1/5 while its binary64 value is .2. The final restored rerun executed 1,245 invocations, with no failure/error/skip. That additional rerun is recorded separately rather than rewriting the earlier counts. All seven production source fingerprints still matched the shared checkout after mutation restoration.

A final coverage-driven addition exercised accepted explicit multiple-choice review overrides and integer strings `20.0`/`2e1` in both numeric directions. The three-class focused suite then executed 1,250 invocations with zero failure/error/skip; see `finalCoveragePathsVerification` and `final-coverage-paths.log`. Production source fingerprints are unchanged, so the existing nine assertion kills remain applicable.
