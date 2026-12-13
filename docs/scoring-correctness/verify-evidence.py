#!/usr/bin/env python3
"""Read-only source/input/artifact identity check. It does not execute or regenerate tests."""
import hashlib
import json
from pathlib import Path

root = Path(__file__).resolve().parents[2]
manifest = json.loads((root / "docs/scoring-correctness/artifacts/evidence-manifest.json").read_text())
failures = []
for group in ("sources", "evidence"):
    for name, expected in manifest[group].items():
        path = root / name
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != expected:
            failures.append(name)
if failures:
    print("Evidence identity changed; affected checks must be rerun:")
    for name in failures:
        print(name)
    raise SystemExit(1)
print(f"Evidence identities agree: {len(manifest['sources'])} source/input files, {len(manifest['evidence'])} evidence files.")
print("This verifies identity only; executed results and limitations are recorded in verification.md.")
