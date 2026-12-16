import json
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from bs4 import BeautifulSoup

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from preview import homepage
import rebuild_examples
from site_paths import CONTENT


class Examples(unittest.TestCase):
    def test_about_uses_only_the_current_manifest(self):
        root = CONTENT / "example" / "Workbench"
        with TemporaryDirectory() as tmp:
            isolated = BeautifulSoup(homepage(root=root, library=Path(tmp)), "html.parser")
            self.assertFalse(isolated.select("[data-notes]"))
            samples = json.loads((CONTENT / "notes.en.json").read_text(encoding="utf-8"))
            index = {slug: {"title": slug.split("/")[-1], "category": slug.split("/")[0]}
                     for slug in samples}
            (Path(tmp) / "notes.mjs").write_text("export default " + json.dumps(index) + ";", encoding="utf-8")
            page = BeautifulSoup(homepage(root=root, library=Path(tmp)), "html.parser")
            self.assertEqual(len(page.select("#about-topics")), 1)
            for lang in ("en", "zh"):
                self.assertEqual(len(page.select(f".intro-{lang} [data-notes]")), 3)

    def test_static_demo_rejects_an_external_vault(self):
        with TemporaryDirectory() as tmp, patch.object(rebuild_examples, "VAULT", Path(tmp)):
            with self.assertRaises(SystemExit):
                rebuild_examples.main()
