"""Run from the site directory with python -B -X utf8 tools/check.py."""
import subprocess
import sys

from site_paths import SITE, WEB


def run(*args):
    subprocess.run(args, cwd=SITE, check=True)


def main():
    run(sys.executable, "-B", "-X", "utf8", "-m", "unittest", "discover", "-s", "tests")
    for module in WEB.rglob("*.mjs"):
        if "vendor" not in module.parts:
            run("node", "--check", module)
    tests = sorted((SITE / "tests").glob("*.mjs"))
    for test in tests:
        run("node", test)
    print(f"{len(tests)} JavaScript test files passed.")


if __name__ == "__main__":
    main()
