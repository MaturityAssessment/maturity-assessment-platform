#!/usr/bin/env python3
"""Reproduce the four confirmed consumer failures against immutable HEAD sources.
Copies sources into a temporary tree; never changes the working implementation.
Run from frontend: python3 scripts/verify-scoring-consumer-baseline.py
"""
from pathlib import Path
import hashlib
import json
import shutil
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
repository = root.parent
baseline_files = [
    'src/app/assessment/assessmentResults.ts',
    'src/app/assessment/assessmentResultsExport.ts',
    'src/app/dashboard/dashboardAssessments.ts',
]
cache = root / 'test-results'
cache.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(prefix='scoring-baseline-', dir=cache) as directory:
    temporary = Path(directory)
    shutil.copytree(root / 'src', temporary / 'src')
    fingerprints = {}
    for relative in baseline_files:
        source = subprocess.check_output(['git', 'show', f'HEAD:frontend/{relative}'], cwd=repository)
        (temporary / relative).write_bytes(source)
        fingerprints[relative] = hashlib.sha256(source).hexdigest()
    source = (root / 'tests/unit/app/assessment/scoringConsumers.test.mts').read_text()
    source = source.split('test("question review units')[0]
    source = source.replace('buildAssessmentResultMetrics, normalizeQuestionScore, getNormalizedQuestionScore', 'buildAssessmentResultMetrics')
    test_path = temporary / 'tests/unit/app/assessment/scoringConsumers.test.mts'
    test_path.parent.mkdir(parents=True, exist_ok=True)
    test_path.write_text(source)
    completed = subprocess.run(['node', '--no-warnings', '--experimental-strip-types', '--test', '--test-isolation=none', str(test_path)], cwd=root, capture_output=True, text=True)
    if completed.returncode == 0 or 'ℹ fail 4' not in completed.stdout or 'AssertionError' not in completed.stdout:
        raise RuntimeError(f'Baseline did not reproduce four assertion failures:\n{completed.stdout}\n{completed.stderr}')
    print(json.dumps({'baselineGitHead': subprocess.check_output(['git','rev-parse','HEAD'], cwd=repository, text=True).strip(), 'baselineSourceSha256': fingerprints, 'exit': completed.returncode, 'expectedAssertionFailures': 4, 'testSourceSha256': hashlib.sha256(source.encode()).hexdigest()}, indent=2))
    print(completed.stdout)
