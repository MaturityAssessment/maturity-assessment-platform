#!/usr/bin/env python3
"""Check sanitized 894 fixture fidelity against a private read-only database capture.

No scoring helpers or expected outputs are read. Labels/free text are intentionally
sanitized; authored numeric rules, identities, graph links and answers must agree.
"""
import argparse
import hashlib
import json
import re
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("capture", type=Path)
parser.add_argument("fixture", type=Path, nargs="?", default=Path(__file__).with_name("model-894-assessments-560-562.json"))
args = parser.parse_args()
raw = json.loads(args.capture.read_text())
fixture = json.loads(args.fixture.read_text())
checks = 0


def equal(actual, expected, label):
    global checks
    checks += 1
    assert actual == expected, label  # Never print private answer content.


def snake(name):
    return re.sub(r"(?<!^)(?=[A-Z])", "_", name).lower()


def fields(saved, source, names):
    for name in names.split():
        value = saved[name]
        original = source[snake(name)]
        if name in ("choiceOptions", "selectionOptions", "dependencyCondition"):
            value = json.loads(value) if isinstance(value, str) else value
            original = json.loads(original) if isinstance(original, str) else original
        equal(value, original, ("field", source["id"], name))


model = fixture["model"]
source = next(m for m in raw["models"] if m["id"] == model["id"])
fields(model, source, "id version autoEvaluated aggregationRule")
levels = [l for l in raw["levels"] if l["maturity_model_id"] == model["id"]]
equal(sorted((l["number"], l["name"]) for l in model["levels"]), sorted((l["number"], l["name"]) for l in levels), "level identities/awards")
parent_fields = "id weight elementKey scoreLimits aggregationRule minimumCoverage minimumIncludedCount childStateGatingRules conditionalGatingRules"
question_ids = set()
for d in model["dimensions"]:
    original_d = next(x for x in raw["dimensions"] if x["id"] == d["id"])
    fields(d, original_d, parent_fields)
    equal(original_d["maturity_model_id"], model["id"], "dimension parent")
    equal(original_d["dimension_id"], d["code"], "dimension code")
    equal(sorted((r["levelNumber"], r["minimumScore"]) for r in d["mappingRules"]), sorted((r["level_number"], r["minimum_score"]) for r in raw["mappingRules"] if r["dimension_id"] == d["id"]), "dimension minima")
    equal({m["id"] for m in d["modules"]}, {m["id"] for m in raw["modules"] if m["dimension_id"] == d["id"]}, "module discovery")
    for m in d["modules"]:
        original_m = next(x for x in raw["modules"] if x["id"] == m["id"])
        fields(m, original_m, parent_fields + " code visible")
        equal(original_m["dimension_id"], d["id"], "module parent")
        equal({p["id"] for p in m["practices"]}, {p["id"] for p in raw["practices"] if p["module_id"] == m["id"]}, "practice discovery")
        for p in m["practices"]:
            original_p = next(x for x in raw["practices"] if x["id"] == p["id"])
            fields(p, original_p, parent_fields + " code")
            equal(original_p["module_id"], m["id"], "practice parent")
            equal({q["id"] for q in p["questions"]}, {q["id"] for q in raw["questions"] if q["practice_id"] == p["id"]}, "question discovery")
            for q in p["questions"]:
                original_q = next(x for x in raw["questions"] if x["id"] == q["id"])
                fields(q, original_q, "id code type weight rangeMax rangeMin required elementKey hiddenScore branchingRule choiceOptions scalePointCount selectionOptions allowNotApplicable notApplicableScore dependencyCondition dependsOnQuestionId booleanCorrectAnswer rangeHighValueIsMaximum scaleHighPointIsMaximum")
                equal(original_q["practice_id"], p["id"], "question parent")
                question_ids.add(q["id"])
equal({d["id"] for d in model["dimensions"]}, {d["id"] for d in raw["dimensions"] if d["maturity_model_id"] == model["id"]}, "dimension discovery")
for a in fixture["assessments"]:
    original = next(x for x in raw["assessments"] if x["id"] == a["id"])
    equal(a["modelId"], original["maturity_model_id"], "assessment original version")
    equal(a["status"], original["status"], "assessment status")
    responses = [r for r in raw["responses"] if r["assessment_id"] == a["id"]]
    equal({r["questionId"] for r in a["responses"]}, {r["question_id"] for r in responses}, "response discovery")
    for r in a["responses"]:
        equal(r["questionId"] in question_ids, True, "response belongs to model")
        original_r = next(x for x in responses if x["question_id"] == r["questionId"])
        for name in "response questionId choiceIndex manualScore responseKey initialScore validationStatus respondentUpdated".split():
            equal(r[name], original_r[snake(name)], ("response", a["id"], r["questionId"], name))
print(json.dumps({"status": "PASS", "assertions": checks, "captureSha256": hashlib.sha256(args.capture.read_bytes()).hexdigest(), "fixtureSha256": hashlib.sha256(args.fixture.read_bytes()).hexdigest(), "scope": "All 894 authored scoring fields, hierarchy/option identities and 560–562 response/reviewer inputs; labels/free text intentionally sanitized"}, indent=2))
