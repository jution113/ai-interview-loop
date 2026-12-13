"""Check coverage and report mutations for backend Java changes in a PR."""

import json
import os
from pathlib import Path
import subprocess
import sys
import xml.etree.ElementTree as ET


SOURCE_ROOT = Path("backend/src/main/java")
REPORTS = Path("backend/build/reports")
JACOCO_REPORT = REPORTS / "jacoco/test/jacocoTestReport.xml"
DIFF_REPORT = REPORTS / "diff-cover.json"
PIT_REPORT = REPORTS / "pitest/mutations.xml"
COVERAGE_MINIMUM = 80
MUTATION_REFERENCE = 60


def report(message):
    print(message, flush=True)
    if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        with Path(summary).open("a") as output:
            output.write(f"- {message}\n")


def changed_sources(base):
    names = subprocess.check_output([
        "git", "diff", "--name-only", "-z", "--diff-filter=ACMRT",
        f"{base}...HEAD", "--", str(SOURCE_ROOT),
    ])
    return {
        Path(os.fsdecode(name)) for name in names.split(b"\0")
        if name.endswith(b".java")
        and Path(os.fsdecode(name)).name not in {"package-info.java", "module-info.java"}
    }


def coverage_inputs(sources):
    root = ET.parse(JACOCO_REPORT).getroot()
    if root.tag != "report":
        raise ValueError("Expected a JaCoCo XML report")
    reported_sources = {
        SOURCE_ROOT / package.attrib["name"] / source.attrib["name"]
        for package in root.findall("package")
        for source in package.findall("sourcefile")
    }
    if missing := sources - reported_sources:
        raise ValueError("JaCoCo entries missing for: " + ", ".join(map(str, sorted(missing))))
    return sorted(
        compiled.attrib["name"].replace("/", ".")
        for package in root.findall("package")
        for compiled in package.findall("class[@sourcefilename]")
        if SOURCE_ROOT / package.attrib["name"] / compiled.attrib["sourcefilename"] in sources
    )


def check_coverage(base, sources):
    subprocess.run([
        "diff-cover", str(JACOCO_REPORT), "--compare-branch", base,
        "--src-roots", str(SOURCE_ROOT), "--ignore-unstaged", "--ignore-staged",
        "--include", *map(str, sorted(sources)), "--format", f"json:{DIFF_REPORT}",
    ], check=True)
    data = json.loads(DIFF_REPORT.read_text())
    total = data["total_num_lines"]
    if not total:
        report("Coverage: not applicable (no changed executable Java lines).")
        return True
    covered = total - data["total_num_violations"]
    passed = covered * 100 >= total * COVERAGE_MINIMUM
    status = "pass" if passed else "fail"
    report(f"Coverage: {status} ({covered}/{total} lines, {covered / total:.2%}, minimum {COVERAGE_MINIMUM}%).")
    return passed


def report_mutations(classes):
    if not classes:
        report("PIT: not applicable (no changed classes).")
        return
    PIT_REPORT.unlink(missing_ok=True)
    result = subprocess.run([
        "backend/gradlew", "-p", "backend", "pitest",
        "-PchangedPitestClasses=" + ",".join(classes),
    ])
    if result.returncode:
        report(f"PIT: report unavailable (exit {result.returncode}, non-blocking).")
        return
    if not PIT_REPORT.exists():
        report("PIT: no mutation report generated (non-blocking).")
        return
    try:
        mutations = ET.parse(PIT_REPORT).getroot().findall("mutation")
    except ET.ParseError as error:
        report(f"PIT: report unreadable ({error}, non-blocking).")
        return
    detected = sum(mutation.attrib["detected"] == "true" for mutation in mutations)
    score = f"{detected / len(mutations):.2%} ({detected}/{len(mutations)})" if mutations else "no mutations"
    report(f"PIT: {score}. Reference: {MUTATION_REFERENCE}% (report only).")


def main(base):
    sources = changed_sources(base)
    if not sources:
        report("Coverage and PIT: not applicable (no changed backend Java sources).")
        return 0
    try:
        classes = coverage_inputs(sources)
        passed = check_coverage(base, sources)
    except (OSError, ValueError, KeyError, ET.ParseError, subprocess.CalledProcessError) as error:
        report(f"Coverage: analysis error ({error}).")
        return 1
    report_mutations(classes)
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
