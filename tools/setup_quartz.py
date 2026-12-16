"""Install the optional Markdown builder at one specific upstream revision."""
from pathlib import Path
from shutil import copyfile, copytree, which
from subprocess import run

from site_paths import QUARTZ, SITE

REVISION = "2e4ef40bc09cc7ba5b82d66fdff6188163fd68f5"
SOURCE = "https://github.com/jackyzha0/quartz.git"


def install():
    npm = which("npm.cmd") or which("npm")
    if not npm:
        raise SystemExit("Install Node and npm first.")
    if QUARTZ.exists():
        raise SystemExit(f"{QUARTZ} already exists. Move it aside to reinstall.")
    QUARTZ.mkdir(parents=True)
    def git(*args):
        run(["git", *args], cwd=QUARTZ, check=True)

    git("init", "--quiet")
    git("config", "core.autocrlf", "false")
    git("fetch", "--depth=1", SOURCE, REVISION)
    git("checkout", "--quiet", "--detach", REVISION)
    config = SITE / "quartz"
    git("apply", config / "site.patch")
    copyfile(config / "quartz.config.yaml", QUARTZ / "quartz.config.yaml")
    copytree(config / "patches", QUARTZ / "patches")
    run([npm, "ci", "--no-fund", "--no-audit"], cwd=QUARTZ, check=True)


if __name__ == "__main__":
    install()
