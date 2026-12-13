#!/usr/bin/env python3
"""Seed defects in temporary copies and require actual assertion failures.
Run from frontend: python3 scripts/verify-scoring-consumer-mutations.py
"""
from pathlib import Path
import subprocess
import json
import hashlib
import os
import shutil
import tempfile

root = Path(__file__).resolve().parents[1]
mutations = [
    ('discard-zero', 'src/app/assessment/assessmentResults.ts', 'score != null && score >= 0 && score <= 1', 'score != null && score > 0 && score <= 1', 'tests/unit/app/assessment/scoringConsumers.test.mts'),
    ('ignore-exact-chart', 'src/app/assessment/assessmentResults.ts', 'if (exactScore != null) {', 'if (false) {', 'tests/unit/app/assessment/scoringConsumers.test.mts'),
    ('wrong-pdf-scale', 'src/app/assessment/assessmentResultsExportClient.tsx', 'Final review score: {formatScore(answer.finalScore)} · {answer.scoreUnits}', 'Final review score: {formatScore(answer.finalScore)} / 5', 'tests/unit/app/assessment/scoringArtifacts.test.mts'),
    ('wrong-campaign-scale', 'src/app/curator/campaigns/[id]/campaignResultsExportClient.ts', 'const resultScaleMax = results.scoreScaleMaximum ?? scaleMax;', 'const resultScaleMax = scaleMax;', 'tests/unit/app/assessment/scoringArtifacts.test.mts'),
    ('restrict-authored-scale', 'src/app/maturity-models/editor/steps/structure/QuestionTypeFields.tsx', 'max={100}', 'max={10}', 'tests/unit/app/assessment/scoringPresentation.test.mts'),
]
results = []
originals = {filename: (root / filename).read_bytes() for _, filename, *_ in mutations}
environment = os.environ.copy()
# A caller collecting baseline artifacts must never overwrite them with mutant
# outputs, and coverage caches must not make one mutation execute another copy.
for variable in ('SCORING_EVIDENCE_DIR', 'SCORING_COVERAGE_DIR'):
    environment.pop(variable, None)
for name, filename, before, after, test in mutations:
    original = originals[filename].decode()
    if original.count(before) != 1:
        raise RuntimeError(f'{name}: mutation target absent or ambiguous')
    with tempfile.TemporaryDirectory(prefix='scoring-consumer-mutation-') as directory:
        temporary = Path(directory)
        copied_root = temporary / 'frontend'
        shutil.copytree(root / 'src', copied_root / 'src')
        shutil.copytree(root / 'tests', copied_root / 'tests')
        shutil.copytree(root / 'messages', copied_root / 'messages')
        shutil.copy(root / 'tsconfig.json', copied_root / 'tsconfig.json')
        (copied_root / 'node_modules').symlink_to(root / 'node_modules', target_is_directory=True)
        references = temporary / 'docs/scoring-correctness/reference'
        references.mkdir(parents=True)
        for reference in ('model-894-assessments-560-562.json', 'model-894-expected.json'):
            shutil.copy(root.parent / 'docs/scoring-correctness/reference' / reference, references / reference)
        path = copied_root / filename
        path.write_text(original.replace(before, after))
        completed = subprocess.run(['node', '--no-warnings', '--experimental-strip-types', '--test', '--test-isolation=none', test], cwd=copied_root, capture_output=True, text=True, env=environment)
        killed = completed.returncode != 0 and 'AssertionError' in completed.stdout + completed.stderr
        results.append({'mutation': name, 'detected': killed, 'exit': completed.returncode, 'test': test, 'isolatedSourceCopy': True, 'failure': '\n'.join(line for line in completed.stdout.splitlines() if line.startswith('✖'))})
        if not killed:
            raise RuntimeError(f'{name}: mutation survived or failed without assertion\n{completed.stdout}\n{completed.stderr}')
    results[-1]['restored'] = all((root / file).read_bytes() == contents for file, contents in originals.items())
    results[-1]['restoredSourceSha256'] = hashlib.sha256((root / filename).read_bytes()).hexdigest()
    if not results[-1]['restored']:
        raise RuntimeError(f'{name}: repository sources changed during mutation run')
print(json.dumps(results, indent=2))
