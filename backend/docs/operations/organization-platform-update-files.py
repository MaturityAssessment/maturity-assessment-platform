#!/usr/bin/env python3
"""Read-only evidence inventory from psql CSV (id,assessment_id,file_path).

Usage: python3 organization-platform-update-files.py EVIDENCE_ROOT paths.csv > files.json
No database connection or writes. Exit 1 for missing, unsafe or unreadable local files.
The external-url sentinel has no local payload. Protect inventories as private data.
"""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import sys


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("csv", type=Path)
    args = parser.parse_args()
    root = args.root.resolve(strict=True)
    if not root.is_dir():
        parser.error("Evidence root must be a directory")
    paths = {}
    with args.csv.open(newline="", encoding="utf-8") as source:
        reader = csv.DictReader(source)
        if not {"id", "assessment_id", "file_path"}.issubset(reader.fieldnames or []):
            parser.error("CSV requires id,assessment_id,file_path headers")
        for row in reader:
            if row["file_path"]:
                paths.setdefault(row["file_path"], []).append(
                    {"evidenceId": row["id"], "assessmentId": row["assessment_id"]})
    result = []
    errors = 0
    for path, refs in sorted(paths.items()):
        item = {"path": path, "references": refs}
        try:
            relative = Path(path)
            if path == "external-url":
                item["status"] = "EXTERNAL"
            elif relative.is_absolute() or ".." in relative.parts:
                item["status"] = "UNSAFE"
            else:
                target = (root / relative).resolve()
                if not target.is_relative_to(root):
                    item["status"] = "UNSAFE"
                elif not target.exists():
                    item["status"] = "MISSING"
                elif not target.is_file():
                    item["status"] = "NOT_FILE"
                else:
                    with target.open("rb") as payload:
                        item.update(status="OK", sha256=hashlib.file_digest(payload, "sha256").hexdigest())
                    item["bytes"] = target.stat().st_size
        except (OSError, RuntimeError):
            item["status"] = "UNREADABLE"
        errors += item["status"] not in ("OK", "EXTERNAL")
        result.append(item)
    json.dump({"distinctPaths": len(paths), "errors": errors, "files": result}, sys.stdout, indent=2)
    print()
    return int(errors > 0)


if __name__ == "__main__":
    sys.exit(main())
