#!/usr/bin/env python3
"""Retain measured JaCoCo data and scoring decisions; no test execution or mathematical oracle."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import xml.etree.ElementTree as ET

parser = argparse.ArgumentParser()
parser.add_argument("xml", type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parents[2]
out = root / "docs/scoring-correctness/artifacts"
raw = args.xml.read_bytes()
report = ET.fromstring(raw)
(out / "backend-jacoco.xml.gz").write_bytes(gzip.compress(raw, mtime=0))
names = {"AssessmentService", "MaturityScoringService", "CanonicalScore", "ConditionalGating", "ScoreLimits",
         "MultipleSelectionScoring", "QuestionBranching", "QuestionDependencies", "TargetProfiles", "ScoringIdentity",
         "ScoringRepairTool", "CampaignService"}

def counters(node):
    result = {}
    for counter in node.findall("counter"):
        kind = counter.attrib["type"]
        if kind not in {"LINE", "BRANCH", "METHOD"}:
            continue
        covered, missed = int(counter.attrib["covered"]), int(counter.attrib["missed"])
        result[kind] = {"covered": covered, "missed": missed,
                        "percentage": round(100 * covered / (covered + missed), 2) if covered + missed else None}
    return result

result = {"jacocoXmlSha256": hashlib.sha256(raw).hexdigest(),
          "execution": "Independent review 13 December 2026: final broad backend regression, final PostgreSQL HTTP/workflow/tool/migration tests, all eleven real definition/Excel persistence checks and final instrumented read-only historical replay. Exploratory failing runs and mutation runs are excluded. Only current matching bytecode contributes.",
          "classes": []}
for package in report.findall("package"):
    for cls in package.findall("class"):
        if cls.attrib["name"].split("/")[-1] not in names:
            continue
        name = "backend/src/main/java/" + package.attrib["name"] + "/" + cls.attrib["sourcefilename"]
        source = root / name
        lines = source.read_text().splitlines()
        entry = {"name": cls.attrib["name"], "source": name,
                 "sourceSha256": hashlib.sha256(source.read_bytes()).hexdigest(), "coverage": counters(cls),
                 "methods": [{"name": method.attrib["name"], "line": method.attrib.get("line"),
                              "coverage": counters(method)} for method in cls.findall("method")]}
        source_file = package.find('sourcefile[@name="' + cls.attrib["sourcefilename"] + '"]')
        entry["uncoveredDecisions"] = [{**line.attrib, "sourceText": lines[int(line.attrib["nr"]) - 1].strip()}
                                       for line in source_file.findall("line") if int(line.attrib.get("mb", 0)) > 0] if source_file is not None else []
        result["classes"].append(entry)
(out / "backend-scoring-coverage.json").write_text(json.dumps(result, indent=2) + "\n")
for cls in result["classes"]:
    print(cls["name"].split("/")[-1], cls["coverage"].get("LINE", {}).get("percentage"),
          cls["coverage"].get("BRANCH", {}).get("percentage"))
