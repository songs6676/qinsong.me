"""Build a standalone sample site under output/ without touching the published reader."""
import json
from pathlib import Path
from shutil import copyfile, copytree, ignore_patterns

from site_paths import CONTENT, LIBRARY, OUTPUT, VAULT, WEB
from note_selection import WebsiteSelection
from preview import homepage
from publish_notes import build


def main():
    if VAULT != CONTENT / "example":
        raise SystemExit("Unset QINSONG_VAULT before rebuilding the bundled demo.")
    files = WebsiteSelection(VAULT).scan()
    expected = {"Thoughts/Thought Experiments/红绿色盲.md", "Thoughts/颜色与命名.md", "References/感质倒置.md"}
    if files.keys() != expected:
        raise SystemExit("The bundled demo needs exactly the three example files.")
    build([], files)
    if json.loads((OUTPUT / "pending-translations.json").read_text(encoding="utf-8")):
        raise SystemExit("Complete the sample translations before updating the demo.")
    manifest = LIBRARY / "notes.mjs"
    notes = json.loads(manifest.read_text(encoding="utf-8").removeprefix("export default ").strip().removesuffix(";"))
    demo = OUTPUT / "example"
    copytree(WEB, demo, ignore=ignore_patterns("workbench", "index.html"), dirs_exist_ok=True)
    target = demo / "workbench"
    (target / "pages").mkdir(exist_ok=True, parents=True)
    for item in notes.values():
        page = Path("pages") / (item["file"] + ".json")
        copyfile(LIBRARY / page, target / page)
    copyfile(manifest, target / "notes.mjs")
    copyfile(LIBRARY / "search.json", target / "search.json")
    (demo / "index.html").write_text(homepage(), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
