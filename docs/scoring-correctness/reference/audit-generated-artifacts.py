#!/usr/bin/env python3
"""Independent readback of generated PDF/XLSX bytes against original option inputs.

Uses only Python's standard library and pdftotext. Does not import production,
consumer helpers or expected-result fixtures. This is consumer evidence; backend
HTTP/persistence execution is measured separately.
"""
import hashlib
import json
import math
import re
import subprocess
import zipfile
from decimal import Decimal, ROUND_HALF_UP, localcontext
from fractions import Fraction as F
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[3]
INPUT = ROOT / "docs/scoring-correctness/reference/model-894-assessments-560-562.json"
ART = ROOT / "docs/scoring-correctness/artifacts"
data = json.loads(INPUT.read_text())
NS = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
checks = 0


def equal(actual, expected, label):
    global checks
    checks += 1
    assert actual == expected, (label, actual, expected)


def rounded(value, places):
    with localcontext() as ctx:
        ctx.prec = 60
        return float((Decimal(value.numerator) / Decimal(value.denominator)).quantize(Decimal(1).scaleb(-places), rounding=ROUND_HALF_UP))


def workbook(path):
    with zipfile.ZipFile(path) as z:
        strings = []
        if "xl/sharedStrings.xml" in z.namelist():
            strings = ["".join(si.itertext()) for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("s:si", NS)]
        relations = {r.attrib["Id"]: r.attrib["Target"] for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
        sheets = {}
        for sheet in ET.fromstring(z.read("xl/workbook.xml")).findall("s:sheets/s:sheet", NS):
            target = relations[sheet.attrib["{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"]]
            target = target.lstrip("/") if target.startswith("/") else "xl/" + target
            rows = []
            for row in ET.fromstring(z.read(target)).findall("s:sheetData/s:row", NS):
                values = []
                for cell in row.findall("s:c", NS):
                    col = 0
                    for c in re.match(r"[A-Z]+", cell.attrib["r"]).group():
                        col = col * 26 + ord(c) - 64
                    while len(values) < col:
                        values.append(None)
                    value = cell.find("s:v", NS)
                    text = value.text if value is not None else None
                    values[col - 1] = strings[int(text)] if cell.get("t") == "s" else "".join(cell.itertext()) if cell.get("t") == "inlineStr" else text if cell.get("t") == "str" else float(text) if text is not None else None
                rows.append(values)
            sheets[sheet.attrib["name"]] = rows
        return sheets


def objects(rows):
    return [dict(zip(rows[0], row)) for row in rows[1:]]


def plain_parent(owner):
    # This is intentionally a bounded original-894 audit, not a second engine.
    equal(owner["aggregationRule"], "AVERAGE", "original parent rule")
    for field in ("scoreLimits", "childStateGatingRules", "conditionalGatingRules"):
        equal(owner[field], [], ("inactive original rules", field))
    for field in ("minimumCoverage", "minimumIncludedCount"):
        equal(owner[field], 0, ("inactive original minima", field))


summary = []
for assessment in data["assessments"]:
    answers = {r["questionId"]: r for r in assessment["responses"]}
    dimensions = []
    dimension_details = {}
    questions = []
    elements = []
    names = {level["number"]: level["name"] for level in data["model"]["levels"]}
    # Explicit direct-parent means, with shape assertions rather than a generic engine.
    equal(data["model"]["aggregationRule"], "AVERAGE", "global rule")
    for d in data["model"]["dimensions"]:
        plain_parent(d)
        modules = []
        dimension_questions = 0
        for m in d["modules"]:
            equal(m["visible"], True, "module visible")
            plain_parent(m)
            practices = []
            for p in m["practices"]:
                plain_parent(p)
                scores = []
                for q in p["questions"]:
                    equal(q["type"], "multiple_choice", "question family")
                    equal(q["branchingRule"], None, "no authored branching in original 894")
                    equal(q["dependsOnQuestionId"], None, "no legacy branching in original 894")
                    equal(answers[q["id"]]["manualScore"], None, "no original manual override")
                    selected = json.loads(q["choiceOptions"])[answers[q["id"]]["choiceIndex"]]
                    score = F(str(selected["score"]))
                    equal(F(str(answers[q["id"]]["response"])), score, "original option transport")
                    questions.append((q["code"], score))
                    scores.append(score)
                    dimension_questions += 1
                    elements.append(("question", ".".join((d["code"], m["code"], p["code"], q["code"])), score))
                practice_score = sum(scores) / len(scores)
                practices.append(practice_score)
                elements.append(("practice", ".".join((d["code"], m["code"], p["code"])), practice_score))
            module_score = sum(practices) / len(practices)
            modules.append(module_score)
            elements.append(("module", ".".join((d["code"], m["code"])), module_score))
        dimension_score = sum(modules) / len(modules)
        dimensions.append((d["code"], dimension_score))
        elements.append(("dimension", d["code"], dimension_score))
        dimension_level = max(rule["levelNumber"] for rule in d["mappingRules"] if F(str(rule["minimumScore"])) <= dimension_score)
        dimension_details[d["code"]] = {"level": names[dimension_level], "questions": dimension_questions}
    global_score = sum(s for _, s in dimensions) / len(dimensions)
    n = len(data["model"]["levels"])
    scaled = n * global_score
    global_level = max(1, (scaled.numerator + scaled.denominator - 1) // scaled.denominator)
    elements.append(("global", "global", global_score))
    xlsx = ART / f"model894-assessment{assessment['id']}.xlsx"
    pdf = ART / f"model894-assessment{assessment['id']}.pdf"
    sheets = workbook(xlsx)
    result = {row[0]: row[1] for row in sheets["Results"] if len(row) > 1}
    equal(result["Overall normalized score (0–1)"], float(global_score), "XLSX canonical global")
    equal(result["Overall maturity level"], names[global_level], "XLSX awarded global label")
    equal(result["Overall display score (1–N)"], rounded(1 + (n - 1) * global_score, 1), "XLSX projected global")
    equal(result["Scale maximum"], n, "XLSX model units")
    equal(result["Score state"], "computed", "XLSX global state")
    equal(len(objects(sheets["Dimensions"])), len(dimensions), "XLSX dimension discovery")
    for row, (code, score) in zip(objects(sheets["Dimensions"]), dimensions):
        equal(row["Dimension"], code, "XLSX dimension identity")
        equal(row["Normalized score (0–1)"], float(score), "XLSX canonical dimension")
        equal(row["Display score (1–N)"], rounded(1 + (n - 1) * score, 1), "XLSX dimension projection")
        equal(row["Score state"], "computed", "XLSX dimension state")
        equal(row["Scale maximum"], n, "XLSX dimension units")
        equal(row["Maturity level"], dimension_details[code]["level"], "XLSX awarded dimension label")
        equal(row["Visible questions"], dimension_details[code]["questions"], "XLSX dimension question count from original hierarchy")
    completion = objects(sheets["Completion"])
    by_element = {(row["Type"], row["Name"]): row for row in completion}
    equal(len(by_element), len(completion), "XLSX no duplicate completion elements")
    equal(set(by_element), {(kind, code) for kind, code, score in elements}, "XLSX all original completion elements")
    for kind, code, score in elements:
        row = by_element[kind, code]
        equal(row["State"], "computed", "XLSX element state")
        equal(row["Normalized score"], float(score), "XLSX element score")
        equal(row["Exact normalized score"], f"{score.numerator}/{score.denominator}", "XLSX element exact rational")
        equal(row["Included count (%)"], 100, "XLSX element count")
        equal(row["Coverage (%)"], 100, "XLSX element coverage")
    bins = [0] * 5
    for code, score in questions:
        bins[min(4, score.numerator * 5 // score.denominator)] += 1
    distribution = objects(sheets["Score distribution"])
    equal(len(distribution), 5, "XLSX histogram bin discovery")
    for i, row in enumerate(distribution):
        equal(row["Normalized score range"], f"{i * 20}–{'<' if i < 4 else ''}{(i + 1) * 20}%", "XLSX histogram labels")
        equal(row["Lower bound (inclusive)"], float(F(i, 5)), "XLSX histogram lower bound")
        equal(row["Upper bound (exclusive except 1)"], float(F(i + 1, 5)), "XLSX histogram upper bound")
        equal(row["Scored items"], bins[i], "XLSX histogram original item count")
        # This presentation percentage travels through binary64 percent multiplication
        # and percent-cell division; permit one representational ULP only here.
        fraction = float(F(bins[i], len(questions)))
        equal(abs(row["Percentage"] - fraction) <= math.ulp(fraction), True, "XLSX histogram fraction within one binary64 ULP")
    equal(sum(row["Scored items"] for row in distribution), len(questions), "XLSX histogram total includes zero")
    rows = objects(sheets["Answer summary"])
    equal(len(rows), len(questions), "XLSX question discovery")
    text = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], check=True, capture_output=True, text=True).stdout
    equal(text.count("Final review score:"), len(questions), "PDF question discovery")
    global_percentage = float(re.search(r"Normalized score:\s*([0-9.]+)%", text).group(1))
    equal(global_percentage, rounded(100 * global_score, 4), "PDF global percentage")
    hero = text.split("Assessment details", 1)[0]
    equal(bool(re.search(r"\n\s*" + re.escape(names[global_level]) + r"\s*\n", hero)), True, "PDF awarded global label")
    overall = re.search(rf"\b([0-9.]+)\s*/\s*{n}\s+overall score", hero)
    equal(overall is not None, True, "PDF projected global and explicit scale")
    equal(float(overall.group(1)), rounded(1 + (n - 1) * global_score, 1), "PDF projected global value")
    equal(bool(re.search(r"State:\s*computed\b", hero)), True, "PDF global state")
    for code, score in dimensions:
        detail = dimension_details[code]
        match = re.search(re.escape(code) + rf"\s+([0-9.]+)\s*/\s*{n}\s*\(([0-9.]+)%\)\s+" + re.escape(detail["level"]) + r"\s+(\d+)\s*$", text, re.MULTILINE)
        equal(match is not None, True, "PDF dimension award, explicit scale and item count")
        equal(float(match.group(1)), rounded(1 + (n - 1) * score, 1), "PDF dimension projected score")
        equal(float(match.group(2)), rounded(100 * score, 4), "PDF dimension canonical percentage")
        equal(int(match.group(3)), detail["questions"], "PDF dimension question count from original hierarchy")
    flat_text = " ".join(text.split())
    for kind, code, score in elements:
        if kind != "question":
            paragraph = f"{code} ({kind}): Computed; included count 100.0%; coverage 100.0%"
            equal(paragraph in flat_text, True, "PDF exact completion paragraph discovery/state/metrics")
    for row, (code, score) in zip(rows, questions):
        equal(row["Final normalized score (0–1)"], float(score), "XLSX original question")
        equal(row["Final review score"], float(score), "XLSX review units")
        equal(row["Question code"], code, "XLSX original question identity")
        equal(row["Review score units"], "Normalized (0–1)", "XLSX original question units")
        equal(row["Score state"], "computed", "XLSX original question state")
        section = text.split(f"[{code}]")[1].split("ANSWER")[0]
        equal(float(re.search(r"Final review score:\s*([0-9.]+)", section).group(1)), float(score), "PDF original question review")
        equal(float(re.search(r"Normalized score:\s*([0-9.]+)%", section).group(1)), float(100 * score), "PDF original question percentage")
        equal("Score state: computed" in section, True, "PDF question state")
        equal("Normalized (0–1)" in section, True, "PDF question units")
    summary.append({"assessmentId": assessment["id"], "independentCanonicalGlobal": str(global_score), "questions": len(questions), "elements": len(elements), "dimensionQuestionCounts": [dimension_details[code]["questions"] for code, score in dimensions], "histogram": bins, "pdfSha256": hashlib.sha256(pdf.read_bytes()).hexdigest(), "xlsxSha256": hashlib.sha256(xlsx.read_bytes()).hexdigest()})
print(json.dumps({"status": "PASS", "assertions": checks, "inputSha256": hashlib.sha256(INPUT.read_bytes()).hexdigest(), "files": summary, "scope": "Original 894 raw-option/direct-parent arithmetic, awarded labels, all 40 element exact fractions/states/completion, original dimension item counts, histogram counts/boundaries; actual PDF text and reopened XLSX numeric cells. No production/reference-output helpers. Only presentation histogram fractions permit one binary64 ULP."}, indent=2))
