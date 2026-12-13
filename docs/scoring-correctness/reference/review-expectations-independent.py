#!/usr/bin/env python3
"""Fresh independent coefficient audit of the original December capture.

This program reads raw authored definitions/responses and checks the committed
expectations. It imports neither the fixture generators nor production code and
never creates/replaces expected fixtures. Its deliberately bounded shape guards
must be extended independently if the original input inventory changes.
"""
import argparse
from collections import Counter, defaultdict
from fractions import Fraction as Q
import hashlib
import json
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("capture", type=Path)
parser.add_argument("expected", type=Path)
args = parser.parse_args()
capture_bytes, expected_bytes = args.capture.read_bytes(), args.expected.read_bytes()
raw, expected = json.loads(capture_bytes), json.loads(expected_bytes)
assert raw["readOnly"] is True
assert hashlib.sha256(capture_bytes).hexdigest() == expected["inputSha256"]
refs = {a["assessmentId"]: a for a in expected["assessments"]}
assert set(refs) == {a["id"] for a in raw["assessments"]}

def index(table, parent):
    groups = defaultdict(list)
    for row in raw[table]:
        groups[row[parent]].append(row)
    return groups

dimensions = index("dimensions", "maturity_model_id")
modules = index("modules", "dimension_id")
practices = index("practices", "module_id")
questions = index("questions", "practice_id")
levels = index("levels", "maturity_model_id")
mapping = index("mappingRules", "dimension_id")
models = {m["id"]: m for m in raw["models"]}
checks = elements_checked = 0
summaries = []

def verify(got, wanted, label):
    global checks
    checks += 1
    assert got == wanted, (label, got, wanted)

for assessment in raw["assessments"]:
    aid = assessment["id"]
    model = models[assessment["maturity_model_id"]]
    maximum = len(levels[model["id"]])
    reference = refs[aid]
    by_id = {(r["type"], r["id"]): r for r in reference.get("elements", [])}
    answers = {r["question_id"]: r for r in raw["responses"] if r["assessment_id"] == aid}
    atoms, missing, visited = {}, [], set()

    # A polynomial {question ID: exact coefficient} is derived from each direct
    # parent. It is evaluated only against separately normalized original answers.
    # This differs from recomputing a bottom-up sequence of aggregate score values.
    def record(kind, ident, terms, count, coverage, state, **extra):
        global elements_checked
        key = kind, ident
        visited.add(key)
        score = sum((atoms[q] * c for q, c in terms.items()), Q(0)) if terms else None
        out = by_id[key]
        verify(Q(out["score"]["exact"]) if out["score"] else None, score, (aid, key, "score"))
        verify(Q(out["includedCount"]["exact"]), count, (aid, key, "count"))
        verify(Q(out["coverage"]["exact"]), coverage, (aid, key, "coverage"))
        verify(out["state"], state, (aid, key, "state"))
        for field, value in extra.items():
            verify(out[field], value, (aid, key, field))
        elements_checked += 1
        return {"terms": terms, "count": count, "state": state, "weight": Q(1), "score": score}

    def parent(kind, owner, children):
        assert not any(owner[k] for k in ("child_state_gating_rules", "conditional_gating_rules", "score_limits", "minimum_coverage", "minimum_included_count")) if kind != "global" else True
        method = owner["aggregation_rule"]
        assert method in ("AVERAGE", "WEIGHTED_AVERAGE")
        active = [c for c in children if c["terms"]]
        total = sum((c["weight"] if method == "WEIGHTED_AVERAGE" else Q(1) for c in active), Q(0))
        coefficients = defaultdict(Q)
        for c in active:
            multiplier = (c["weight"] if method == "WEIGHTED_AVERAGE" else Q(1)) / total
            for q, term in c["terms"].items():
                coefficients[q] += term * multiplier
        contribution = [Q(0) if c["state"] == "withheld" else c["count"] for c in children]
        count = sum(contribution, Q(0)) / len(children) if children else Q(0)
        all_weights = sum((c["weight"] for c in children), Q(0))
        coverage = sum((c["weight"] * v for c, v in zip(children, contribution)), Q(0)) / all_weights if method == "WEIGHTED_AVERAGE" and all_weights else count
        score = sum((atoms[q] * c for q, c in coefficients.items()), Q(0)) if coefficients else None
        extra = {}
        if kind == "dimension":
            extra["level"] = None if score is None else max(r["level_number"] for r in mapping[owner["id"]] if Q(str(r["minimum_score"])) <= score)
        if kind == "global":
            scaled = score * maximum
            extra["level"] = max(1, (scaled.numerator + scaled.denominator - 1) // scaled.denominator)
        result = record(kind, aid if kind == "global" else owner["id"], dict(coefficients), count, coverage, "computed" if coefficients else "withheld", **extra)
        result["weight"] = Q(str(owner.get("weight", 1)))
        return result

    # This legacy assessment includes objective scores 3–5 in an unknown scale.
    # Refuse to manufacture a conversion, while still proving the blocking input.
    invalid_manual = [r for qlist in questions.values() for q in qlist
                      if q["id"] in answers and (r := answers[q["id"]])["validation_status"] == "ADJUSTED"
                      and q["type"] != "open_answer" and r["manual_score"] is not None
                      and not 0 <= r["manual_score"] <= 1]
    if invalid_manual:
        verify(reference["inputSufficient"], False, (aid, "invalid legacy manual units"))
        verify(reference["numericalInputsSufficient"], False, (aid, "no invented expected result"))
        summaries.append({"assessmentId": aid, "status": "BLOCKED_UNKNOWN_OBJECTIVE_MANUAL_UNITS"})
        continue

    dim_nodes = []
    for dimension in dimensions[model["id"]]:
        module_nodes = []
        for module in modules[dimension["id"]]:
            assert module["visible"] is True
            practice_nodes = []
            for practice in practices[module["id"]]:
                local = questions[practice["id"]]
                by_code = {q["code"]: q for q in local}
                local_by_id = {q["id"]: q for q in local}
                def visible(q):
                    if q["branching_rule"]:
                        tree = q["branching_rule"]["when"]
                        assert tree["kind"] == "and"
                        for clause in tree["conditions"]:
                            assert clause["kind"] == "parent"
                            ancestor = by_code[clause["code"]]
                            response = answers.get(ancestor["id"])
                            if not visible(ancestor) or response is None:
                                return False
                            predicate = clause["predicate"]
                            if predicate["kind"] == "in":
                                assert ancestor["type"] == "boolean" and response["response"] in (0, 1, True, False)
                                if bool(response["response"]) not in predicate["values"]:
                                    return False
                            else:
                                assert predicate["kind"] == "answered"
                        return True
                    if q["depends_on_question_id"] is not None:
                        ancestor = local_by_id[q["depends_on_question_id"]]
                        assert json.loads(q["dependency_condition"]) == {"type": "boolean", "answers": [True]}
                        return visible(ancestor) and ancestor["id"] in answers and bool(answers[ancestor["id"]]["response"])
                    return True
                question_nodes = []
                for question in local:
                    qid, typ = question["id"], question["type"]
                    presented = visible(question)
                    response = answers.get(qid) if presented else None
                    if not presented and question["hidden_score"] is None:
                        continue
                    value, answered = None, response is not None
                    defaulted = not presented and question["hidden_score"] is not None
                    if defaulted:
                        value = Q(str(question["hidden_score"]))
                    elif answered:
                        raw_answer = response["response"]
                        manual = response["manual_score"]
                        if manual is not None and (typ == "open_answer" or response["validation_status"] == "ADJUSTED"):
                            value = (Q(str(manual)) - 1) / (maximum - 1) if typ == "open_answer" else Q(str(manual))
                        elif typ == "boolean":
                            value = Q(bool(int(raw_answer)) == question["boolean_correct_answer"])
                        elif typ == "likert":
                            value = Q(int(raw_answer) - 1, question["scale_point_count"] - 1)
                            if not question["scale_high_point_is_maximum"]: value = 1 - value
                        elif typ in ("numeric", "percentage"):
                            value = Q(int(raw_answer) - question["range_min"], question["range_max"] - question["range_min"])
                            if not question["range_high_value_is_maximum"]: value = 1 - value
                        elif typ == "multiple_choice":
                            options = json.loads(question["choice_options"])
                            index = response["choice_index"]
                            if index is None:
                                candidates = [i for i, option in enumerate(options) if Q(str(raw_answer)) == Q(str(option["score"]))]
                                assert len(candidates) == 1, (aid, qid, "legacy answer identity is ambiguous")
                                index = candidates[0]
                            assert Q(str(raw_answer)) == Q(str(options[index]["score"]))
                            value = Q(str(options[index]["score"]))
                        else:
                            assert typ == "open_answer"
                    elif question["required"]:
                        missing.append(qid)
                    if value is not None: atoms[qid] = value
                    count = Q(100 if answered or defaulted else 0)
                    state = "computed" if value is not None else "unscored" if answered else "unanswered"
                    node = record("question", qid, {qid: Q(1)} if value is not None else {}, count, count, state,
                                  visible=presented, scoreSource="default" if defaulted else "respondent" if answered else None)
                    node["weight"] = Q(str(question["weight"]))
                    question_nodes.append(node)
                practice_nodes.append(parent("practice", practice, question_nodes))
            module_nodes.append(parent("module", module, practice_nodes))
        dim_nodes.append(parent("dimension", dimension, module_nodes))
    global_node = parent("global", model, dim_nodes)
    verify(visited, set(by_id), (aid, "all intermediate elements discovered"))
    verify(reference["inputSufficient"], not missing, (aid, "missing required answer"))
    verify(reference["missingRequiredQuestionIds"], missing, (aid, "missing question identities"))
    summaries.append({"assessmentId": aid, "status": "AGREES" if not missing else "BLOCKED_MISSING_ORIGINAL_REQUIRED_ANSWER",
                      "canonicalGlobal": str(global_node["score"]), "elements": len(visited)})

assert len(summaries) == 16
assert Counter(s["status"] for s in summaries) == {"AGREES": 14, "BLOCKED_MISSING_ORIGINAL_REQUIRED_ANSWER": 1, "BLOCKED_UNKNOWN_OBJECTIVE_MANUAL_UNITS": 1}
print(json.dumps({"status": "AGREES_14_ELIGIBLE_2_BLOCKED", "captureSha256": hashlib.sha256(capture_bytes).hexdigest(),
                  "expectedSha256": hashlib.sha256(expected_bytes).hexdigest(), "elementsChecked": elements_checked,
                  "assertions": checks, "assessments": summaries,
                  "scope": "Independent expanded coefficients, original option identities, response normalization, every intermediate state/completion/level; no production code or prior result snapshots."}, indent=2))
