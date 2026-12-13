#!/usr/bin/env python3
"""Deliberately seed consumer defects, require assertion failures, always restore files.
Run from frontend: python3 scripts/verify-scoring-consumer-mutations.py
"""
from pathlib import Path
import subprocess
import json
import hashlib

root = Path(__file__).resolve().parents[1]
mutations = [
    ('discard-zero', 'src/app/assessment/assessmentResults.ts', 'score != null && score >= 0 && score <= 1', 'score != null && score > 0 && score <= 1', 'tests/unit/app/assessment/scoringConsumers.test.mts'),
    ('ignore-exact-chart', 'src/app/assessment/assessmentResults.ts', 'if (exactScore != null) {', 'if (false) {', 'tests/unit/app/assessment/scoringConsumers.test.mts'),
    ('wrong-pdf-scale', 'src/app/assessment/assessmentResultsExportClient.tsx', 'Final review score: {formatScore(answer.finalScore)} · {answer.scoreUnits}', 'Final review score: {formatScore(answer.finalScore)} / 5', 'tests/unit/app/assessment/scoringArtifacts.test.mts'),
]
results = []
for name, filename, before, after, test in mutations:
    path = root / filename
    original = path.read_text()
    if original.count(before) != 1:
        raise RuntimeError(f'{name}: mutation target absent or ambiguous')
    try:
        path.write_text(original.replace(before, after))
        completed = subprocess.run(['node', '--no-warnings', '--experimental-strip-types', '--test', '--test-isolation=none', test], cwd=root, capture_output=True, text=True)
        killed = completed.returncode != 0 and 'AssertionError' in completed.stdout + completed.stderr
        results.append({'mutation': name, 'detected': killed, 'exit': completed.returncode, 'test': test, 'failure': '\n'.join(line for line in completed.stdout.splitlines() if line.startswith('✖'))})
        if not killed:
            raise RuntimeError(f'{name}: mutation survived or failed without assertion\n{completed.stdout}\n{completed.stderr}')
    finally:
        path.write_text(original)
    results[-1]['restored'] = path.read_text() == original
    results[-1]['restoredSourceSha256'] = hashlib.sha256(path.read_bytes()).hexdigest()
    if not results[-1]['restored']:
        raise RuntimeError(f'{name}: source restoration failed')
print(json.dumps(results, indent=2))
