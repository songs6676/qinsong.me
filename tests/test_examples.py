import json
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from bs4 import BeautifulSoup

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from about_page import outline_parts
from preview import homepage
import rebuild_examples
from site_paths import CONTENT


class Examples(unittest.TestCase):
    def test_goal_links_only_target_selected_notes_in_both_languages(self):
        for language, goal in [("zh", "理解并创造智能"), ("en", "Understand and create intelligence.")]:
            with self.subTest(language=language):
                source = f"- Goals\n    - {goal}"
                slug = "thoughts/智能和意识"
                notes = {slug: {"title": "智能和意识", "category": "Thoughts"}}
                _, html = outline_parts(source, notes, language)
                button = BeautifulSoup(html, "html.parser").select_one("button[data-notes]")
                self.assertEqual(json.loads(button["data-notes"]), [slug])
                _, html = outline_parts(source, {}, language)
                self.assertNotIn("data-notes", html)
                self.assertNotIn(slug, html)

    def test_contact_can_follow_a_longer_introduction(self):
        for lang, word in (("zh", "交流"), ("en", "chat")):
            hello, _ = outline_parts(f"- Song\n- Hello!\n- {word}\n- {word}", {}, lang)
            doc = BeautifulSoup(hello, "html.parser")
            self.assertEqual(len(doc.select(".chat-trigger")), 1)
            trigger = doc.select_one("li:nth-child(3) .chat-trigger")
            self.assertEqual(trigger.text, word)
            self.assertEqual(trigger["popovertarget"], "chat-links")

    def test_reworded_beliefs_and_topic_links(self):
        world = "The world exists independently of us, but our brains construct the world we experience."
        mind = "Intelligence and consciousness can be created. Free will is an illusion."
        source = (f"- Topics\n    - {world}\n    - {mind}\n"
                  "    - Contentment & gratitude (See also [[Joy]])\n"
                  "    - Emergence [[Examples]]")
        notes = {"thoughts/" + title.lower(): {"title": title, "category": "Thoughts"}
                 for title in ("Joy", "Examples")}
        _, groups = outline_parts(source, notes, "en")
        doc = BeautifulSoup(groups, "html.parser")
        self.assertEqual(doc.select_one("[data-works=perception]").text, world)
        self.assertEqual(doc.select_one("[data-works=consciousness]").text, mind)
        gratitude = doc.select_one("button[data-notes]")
        self.assertEqual(gratitude.text, "Contentment & gratitude")
        self.assertEqual(json.loads(gratitude["data-notes"]), ["thoughts/joy"])
        self.assertFalse(doc.select_one("[data-swarm=emergence]").has_attr("data-notes"))
        self.assertEqual(doc.select_one("a.topic-article")["href"], "#world/thoughts%2Fexamples")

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
