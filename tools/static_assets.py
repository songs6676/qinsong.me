"""Package the frontend separately from mutable articles and their index."""

import json
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

from bs4 import BeautifulSoup
from site_paths import OUTPUT, QUARTZ, SITE, WEB

STATIC = ("*.mjs", "phase.svg", "collections/*.mjs", "notes/*.mjs", "particles/*.mjs",
          "styles/*.css", "theme/*.mjs", "covers/catalog.mjs", "covers/*.jpg",
          "vendor/quartz-graph/*.mjs", "vendor/quartz-graph/*.js", "vendor/quartz-graph/*-LICENSE.txt",
          "vendor/swarmalators/*.mjs", "vendor/swarmalators/LICENCE")


def bundle_assets(root, index):
    # Build only the public allowlist. The vault and the reader never enter esbuild.
    head, start, rest = index.partition("<!-- ASSETS -->")
    assets, end, tail = rest.partition("<!-- /ASSETS -->")
    if not start or not end:
        raise ValueError("Missing asset markers in the homepage template.")
    tags = BeautifulSoup(assets, "html.parser")
    with TemporaryDirectory(dir=OUTPUT, prefix="bundle-") as folder:
        scratch = Path(folder)
        for pattern in STATIC:
            for source in WEB.glob(pattern):
                if source.resolve() != source or not source.is_file():
                    raise ValueError("Unexpected file or link in the static asset list.")
                passthrough = source.suffix in {".svg", ".js", ".txt", ""}
                target = (root if passthrough else scratch) / source.relative_to(WEB)
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, target)

        entries = {"header.mjs": [], "home.mjs": [], "site.css": []}
        for i, script in enumerate(tags.select('script[type="module"]')):
            source = script.get("src")
            if not source:
                source = f"./inline-{i}.mjs"
                (scratch / source).write_text(script.string, encoding="utf-8")
            entry = "header.mjs" if script.get("blocking") == "render" else "home.mjs"
            entries[entry].append(f'import "{source}";')
        for css in tags.select('link[rel="stylesheet"]'):
            entries["site.css"].append(f'@import "{css["href"]}";')
        for name, lines in entries.items():
            (scratch / name).write_text("\n".join(lines), encoding="utf-8")
        built = json.loads(subprocess.check_output(
            ["node", str(SITE / "tools/bundle.mjs"), str(root), str(QUARTZ)], cwd=scratch, encoding="utf-8"))

    # Only paths with a content fingerprint can be cached across deployments.
    (root / "_headers").write_text(
        "/static/*\n  Cache-Control: public, max-age=31536000, immutable\n", encoding="utf-8")
    return head + "\n  ".join([
        f'<link rel="stylesheet" href="{built["site.css"]}">',
        '<link rel="modulepreload" href="./workbench/notes.mjs">',
        *(f'<link rel="modulepreload" href="{url}">' for url in built["preload"]),
        f'<script type="module" blocking="render" src="{built["header.mjs"]}"></script>',
        f'<script type="module" src="{built["home.mjs"]}"></script>',
    ]) + tail


if __name__ == "__main__":
    # Package the checked-in site only. Never pick up a local preview or vault.
    from tempfile import mkdtemp

    OUTPUT.mkdir(exist_ok=True)
    destination = Path(mkdtemp(prefix="static-", dir=OUTPUT))
    html = bundle_assets(destination, (WEB / "index.html").read_text(encoding="utf-8"))
    (destination / "index.html").write_text(html, encoding="utf-8")
    shutil.copytree(WEB / "workbench", destination / "workbench")
    print(destination)
