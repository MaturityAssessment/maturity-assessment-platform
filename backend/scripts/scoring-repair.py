#!/usr/bin/env python3
"""Offline scoring comparison/correction launcher. Explicit database env; never reads application credentials."""
import os
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
CLASSPATH = ROOT / "backend/target/scoring-classpath.txt"
if not os.environ.get("SCORING_DB_URL"):
    raise SystemExit("SCORING_DB_URL required (JDBC PostgreSQL URL); use SCORING_DB_USER/SCORING_DB_PASSWORD as appropriate")
subprocess.run(["mvn", "-q", "-f", str(ROOT / "backend/pom.xml"), "-DskipTests", "compile",
                "dependency:build-classpath", "-Dmdep.outputFile=" + str(CLASSPATH)], check=True)
subprocess.run(["java", "-cp", str(ROOT / "backend/target/classes") + os.pathsep + CLASSPATH.read_text().strip(),
                "com.master_thesis.maturity_assessment.assessments.services.ScoringRepairTool", *sys.argv[1:]], check=True, cwd=ROOT)
