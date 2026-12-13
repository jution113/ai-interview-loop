"""Exercise the gate with real Git and diff-cover, using a PIT process fixture."""

from pathlib import Path
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET


SCRIPT = Path(__file__).with_name("backend-verification.py").resolve()


def check_gate(directory, base, exit_code, *messages):
    result = subprocess.run(
        [sys.executable, str(SCRIPT), base],
        cwd=directory,
        capture_output=True,
        text=True,
    )
    output = result.stdout + result.stderr
    assert result.returncode == exit_code, output
    assert all(message in output for message in messages), output
    for line in output.splitlines():
        if line.startswith(("Coverage:", "Coverage and PIT:", "PIT:")):
            print(line)


def write_coverage(report_path, covered):
    report = ET.Element("report", name="fixture")
    package = ET.SubElement(report, "package", name="fixture")
    ET.SubElement(package, "class", name="fixture/Sample", sourcefilename="Sample.java")
    ET.SubElement(package, "class", name="fixture/Sample$Nested", sourcefilename="Sample.java")
    ET.SubElement(package, "class", name="fixture/Unchanged", sourcefilename="Unchanged.java")
    source = ET.SubElement(package, "sourcefile", name="Sample.java")
    for index in range(5):
        ET.SubElement(
            source, "line", nr=str(index + 3), mi=str(int(index >= covered)),
            ci=str(int(index < covered)), mb="0", cb="0",
        )
    ET.ElementTree(report).write(report_path)


def main():
    with tempfile.TemporaryDirectory(prefix="interviewloop-gate-") as directory:
        root = Path(directory)

        def git(*args):
            return subprocess.check_output(["git", "-C", directory, *args], text=True).strip()

        def commit(message):
            git("add", ".")
            git("commit", "-qm", message)
            return git("rev-parse", "HEAD")

        git("init", "-q")
        git("config", "user.name", "Gate fixture")
        git("config", "user.email", "fixture@example.invalid")
        (root / "README").write_text("base\n")
        base = commit("base")
        check_gate(root, base, 0, "no changed backend Java sources")

        source = root / "backend/src/main/java/fixture/Sample.java"
        source.parent.mkdir(parents=True)
        methods = "".join(f"int f{i}() {{ return {i}; }}\n" for i in range(5))
        source.write_text("package fixture;\nclass Sample {\n" + methods + "}\n")
        commit("add sample")
        check_gate(root, base, 1, "analysis error")

        jacoco = root / "backend/build/reports/jacoco/test/jacocoTestReport.xml"
        jacoco.parent.mkdir(parents=True)
        gradle = root / "backend/gradlew"
        gradle.write_text(r'''#!/bin/sh
set -eu
test "$4" = "-PchangedPitestClasses=fixture.Sample,fixture.Sample\$Nested"
mkdir -p backend/build/reports/pitest
printf '%s' '<mutations><mutation detected="true"/><mutation detected="false"/></mutations>' > backend/build/reports/pitest/mutations.xml
''')
        gradle.chmod(0o755)

        for covered, exit_code in ((3, 1), (4, 0), (5, 0)):
            write_coverage(jacoco, covered)
            check_gate(root, base, exit_code, f"({covered}/5 lines", "PIT: 50.00%", "Reference: 60%")

        jacoco.write_text(jacoco.read_text().replace('sourcefile name="Sample.java"', 'sourcefile name="Wrong.java"'))
        check_gate(root, base, 1, "JaCoCo entries missing")


if __name__ == "__main__":
    main()
