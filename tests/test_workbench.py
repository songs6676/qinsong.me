"""Offline regression checks using synthetic vault and Quartz files."""
from pathlib import Path
from tempfile import TemporaryDirectory
import sys
import unittest
from unittest.mock import patch

from bs4 import BeautifulSoup

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import note_selection
import note_translations
import publish_notes
from reading_index import passages


class WorkbenchTest(unittest.TestCase):
    def test_search_uses_visible_text_and_direct_references_only(self):
        html = """<p>Hello <em>world</em>. <a href="#world/b%2Fc">Next</a> time.</p>
        <ul><li>One<ul><li>Two</li></ul></li></ul>
        <div class="transclude"><p><a href="#world/a">Quoted link</a></p></div>
        <p><a href="#world/b%2Fc">Next</a></p>
        <p hidden>hidden</p><p><span class="wb-unavailable">missing</span></p>
        <svg><title>drawing</title></svg>"""
        result = passages(html, {"b/c": "dest", "a": "embedded"}, False)
        self.assertEqual(result["text"], {
            0: "Hello world. Next time.", 1: "One", 2: "Two", 3: "Quoted link", 4: "Next",
        })
        self.assertEqual(result["links"], {"dest": [0, "Next"]})
        self.assertEqual(passages(html, {}, False)["links"], {})

    def test_search_skips_unused_journal_prompts_without_renumbering_answers(self):
        html = """<div class="markdown-preview-view"><h1 id="journal">Journal</h1><p>First</p>
        <h1 id="well-being">Well-being</h1><ul><li>Good</li></ul>
        <h1 id="what-made-my-day">What made my day</h1><ul><li>  </li></ul></div>"""
        result = passages(html, {}, True)
        self.assertEqual(result["text"], {1: "First", 2: "Well-being", 3: "Good"})

    def test_featured_excerpt_is_drawn_from_the_current_note(self):
        def excerpt(html, english=False):
            return publish_notes.featured_excerpt(BeautifulSoup(html, "html.parser"), english)

        lead = "这是现在正文里的第一句话。"
        line = "一个好的理论可以解释很多现象。"
        self.assertEqual(excerpt(f"<p>{lead}</p><ul><li><em>{line}</em>还有一句。</li></ul>"), line)
        self.assertEqual(excerpt(f"<blockquote><p>{line}</p></blockquote><p>{lead}</p>"), lead)
        self.assertEqual(excerpt("<p>太短。</p><details><p>一个好的理论可以解释很多现象。</p></details>"), "")
        self.assertEqual(excerpt("<p>A good theory explains a lot. Next sentence.</p>", True),
                         "A good theory explains a lot.")

    def test_brief_is_based_on_visible_text(self):
        def brief(text, category="Thoughts"):
            return publish_notes.is_brief(category, BeautifulSoup(text, "html.parser"))

        self.assertTrue(brief('<a href="' + "x" * 150 + '">短记</a>', "Thoughts/Thought Experiments"))
        self.assertTrue(brief("A quick reflection", "Reflections"))
        self.assertTrue(brief("A circuit test", "Technical"))
        self.assertTrue(brief("<p>" + "字 " * 140 + "</p>"))
        self.assertFalse(brief("字" * 141))
        self.assertFalse(brief("<li> </li>"))
        self.assertFalse(brief("中文房间", "References"))
        self.assertFalse(brief("今天", "Journal"))

    def test_english_only_uses_current_selected_text(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "translations.json"
            path.write_text('{"a":{"title":"Hello","passages":{"你好":"Hello <script>"}},'
                            '"b":{"title":"Private","passages":{"秘密":"Secret"}}}', encoding="utf-8")
            with patch.object(note_translations, "TRANSLATIONS", path):
                translations = note_translations.english_notes({"a": {}})
            self.assertEqual(list(translations), ["a"])
            body = BeautifulSoup('<p id="one">你好</p>', "html.parser")
            render = note_translations.english_html
            self.assertEqual(render(body, "a", translations, {}), '<p id="one">Hello &lt;script&gt;</p>')
            self.assertEqual(body.text, "你好")
            self.assertIsNone(render(body, "b", translations, {}))
            body.p.string = "原文变了"
            self.assertIsNone(render(body, "a", translations, {}))

    def test_embedded_english_follows_the_selected_source(self):
        translations = {"a": {"passages": {}}, "b": {"passages": {"例子": "An example"}}}
        body = BeautifulSoup('<div class="transclude"><h1>标题</h1><p>例子</p>'
                             '<a class="transclude-src" href="#world/b">View original</a></div>',
                             "html.parser")
        html = note_translations.english_html(body, "a", translations, {"标题": "Title"})
        self.assertIn('<h1>Title</h1><p>An example</p>', html)
        self.assertIn('href="#world/b"', html)
        del translations["b"]
        self.assertIsNone(note_translations.english_html(body, "a", translations, {}))

    def test_translation_queue_only_lists_new_or_changed_source_text(self):
        body = BeautifulSoup("""
            <p>已有译文</p><p>新增内容</p><p>另一段</p>
            <a href="#world/b">另一篇</a>
            <span class="wb-unavailable"><span lang="zh">未收录</span></span>
            <div class="transclude"><p>嵌入内容</p><a class="transclude-src" href="#world/b">View original</a></div>
            <p>末段</p>""", "html.parser")
        entries = {"a": {"title": "Example", "passages": {"已有译文": "Translated"}}}
        for translations, expected in [
            ({}, ["已有译文", "新增内容", "另一段", "末段"]),
            (entries, ["新增内容", "另一段", "末段"]),
        ]:
            missing = []
            html = note_translations.english_html(body, "a", translations, {"另一篇": None}, missing=missing)
            self.assertIsNone(html)
            self.assertEqual(missing, expected)

    def test_only_approved_attachments(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            assets = root / "Assets"
            (root / "private.png").touch()
            self.assertEqual(publish_notes.approved_images(assets), set())
            assets.mkdir()
            (assets / "ignored.md").touch()
            (assets / "included.png").touch()
            self.assertEqual(publish_notes.approved_images(assets), {assets / "included.png"})

    def test_strip_quartz_link_icons_only(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "example.html"
            path.write_text("""<article>
                <h2 id="research">Research<a role="anchor" href="#research"><svg><path/></svg></a></h2>
                <a href="#research">Jump to research</a>
                <a href="https://example.org/">Paper<svg class="external-icon"><path/></svg></a>
                <figure><svg><path/></svg></figure>
            </article>""", encoding="utf-8")
            body = publish_notes.read_article(path, "thoughts/note", {}, {}, {})
        self.assertEqual(body.select_one("h2#research").get_text(), "Research")
        self.assertIsNone(body.select_one("h2 a, a svg"))
        self.assertIsNotNone(body.select_one("figure svg path"))
        self.assertEqual([(a.get_text(), a["href"]) for a in body.select("a")], [
            ("Jump to research", "#world/thoughts%2Fnote/research"),
            ("Paper", "https://example.org/"),
        ])

    def test_citations(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "example.html"
            path.write_text("""<article>
                <a href="../methods/read#intro">Read</a>
                <a href="https://example.org/">Example</a>
                <a href="../projects/Private">A label</a>
                <div class="transclude"><a class="transclude-inner" href="../research/Private">Private</a></div>
                <a href="../research/Private">Private</a>
                <ul><li><a class="internal" href="../research/Private">Private</a></li></ul>
                <svg><text><tspan>Private.excalidraw</tspan></text></svg>
                <img src="../projects/Private.png" alt="Private"/>
                <div class="transclude"><p>Quoted</p>
                <a class="transclude-src" href="../methods/read">Link to original</a></div>
                <p>Mine</p></article>""",encoding="utf-8")
            body = publish_notes.read_article(path,"thoughts/note",{"methods/read":"methods/read"},{},{},{"A label"})
            self.assertNotIn("Private",str(body))
            self.assertIsNone(body.select_one("li .wb-unavailable"))
            self.assertIsNotNone(body.select_one("span.wb-unavailable"))
            self.assertIn("A label",body.get_text())
            self.assertEqual([a["href"] for a in body.select("a")],
                             ["#world/methods%2Fread/intro","https://example.org/","#world/methods%2Fread"])
            self.assertEqual([b["text"] for _,b in publish_notes.extract_blocks(body)],["Mine"])

    def test_featured_requires_opt_in_and_a_unique_checkbox(self):
        entry = note_selection.website_entry
        for setting in ("", "website: false", "website_reference: true"):
            self.assertIsNone(entry(f"---\n{setting}\nfeatured: true\n---\nBody".encode()))
        for reference in ("true", "false"):
            data = f"---\r\nwebsite: true\r\nwebsite_reference: {reference}\r\nfeatured: true\r\n---\r\nBody"
            self.assertEqual(entry(data.encode()), (b"Body", reference == "true", True, False))
        for setting in ("", "featured: false # no", 'featured: "true"', "featured: yes",
                        "other:\n  featured: true", "featured: true\nfeatured: false"):
            data = f"---\nwebsite: true\n{setting}\n---\nfeatured: true".encode()
            self.assertFalse(entry(data).featured)

    def test_website_checkbox(self):
        body = note_selection.website_body
        self.assertEqual(body(b"\xef\xbb\xbf---\r\nwebsite: true\r\nsecret: hidden\r\n---\r\nHello"), b"Hello")
        self.assertEqual(body(b"---\nwebsite: true # opt-in\n---\nTest"), b"Test")
        for header in ("public: true", "website: false", "website: yes", 'website: "true"',
                       "parent:\n  website: true", "website: true\nwebsite: false", "website: ["):
            self.assertIsNone(body(f"---\n{header}\n---\nwebsite: true".encode()), header)
        self.assertIsNone(body(b"website: true"))
        self.assertIsNone(body(b"---\nwebsite: true"))

    def test_reference_checkbox_only_controls_group(self):
        entry = note_selection.website_entry
        category = note_selection.website_category
        for setting in ("", "website: false", "public: true"):
            self.assertIsNone(entry(f"---\n{setting}\nwebsite_reference: true\n---\nBody".encode()))
        for text, expected in (("true", True), ("false", False), ('"true"', None),
                               ("yes", None), ("true\nwebsite_reference: false", None)):
            data = f"---\nwebsite: true\nwebsite_reference: {text}\n---\nBody".encode()
            self.assertEqual(entry(data), (b"Body", expected, False, False))
        self.assertIsNone(entry(b"---\nwebsite: true\nother:\n  website_reference: true\n---\nBody").reference)
        self.assertEqual(category("Thoughts/Note.md", True), "References")
        self.assertEqual(category("References/Note.md", False), "Thoughts")
        self.assertEqual(category("References/Note.md", None), "References")
        self.assertEqual(category("Thoughts/Thought Experiments/Note.md", False), "Thoughts/Thought Experiments")

    def test_workbench_categories_follow_folders_but_preserve_the_note_url(self):
        with TemporaryDirectory() as temp:
            vault = Path(temp).resolve()
            selection = note_selection.WebsiteSelection(vault)
            thought = vault / "Workbench/Thoughts/Note.md"
            thought.parent.mkdir(parents=True)
            thought.write_text("---\nwebsite: true\nfeatured: true\n---\nNote")
            route = "Thoughts/Note.md"
            self.assertEqual(selection.scan(), {route: thought})
            category = note_selection.website_category
            for folder, expected in (("Reflections/Nested", "Reflections"), ("Projects", "Technical"),
                                     ("Projects/Finished/Example", "Technical")):
                moved = vault / "Workbench" / folder / thought.name
                moved.parent.mkdir(parents=True)
                (moved.parent / "Draft.md").write_text("---\nwebsite: false\nfeatured: true\n---\nDraft")
                thought.rename(moved)
                self.assertEqual(selection.scan(), {route: moved})
                for flag in (None, False):
                    self.assertEqual(category(route, flag, source=moved), expected)
                self.assertEqual(category(route, True, source=moved), "References")
                self.assertEqual(category(route, True, True, source=moved), "Journal")
                moved.rename(thought)
                self.assertEqual(selection.scan(), {route: thought})
            for folder in ("Workbench/Reflections about", "Other/Reflections", "Workbench/Thoughts",
                           "Workbench/Projects archive", "Other/Projects", "Workbench/Thoughts/Projects"):
                self.assertEqual(category(route, None, source=vault / folder / "Note.md"), "Thoughts")

    def test_journal_checkbox_only_controls_group(self):
        entry = note_selection.website_entry
        for setting in ("", "website: false", 'website: "true"', "featured: true"):
            self.assertIsNone(entry(f"---\n{setting}\nwebsite_journal: true\n---\nBody".encode()))
        for setting in ("false", '"true"', "yes", "true\nwebsite_journal: true"):
            data = f"---\nwebsite: true\nwebsite_journal: {setting}\n---\nBody".encode()
            self.assertFalse(entry(data).journal)
        chosen = entry(b"---\nwebsite: true\nwebsite_journal: true\nwebsite_reference: true\n---\nBody")
        self.assertEqual(chosen.body, b"Body")
        self.assertTrue(chosen.journal)
        category = note_selection.website_category
        self.assertEqual(category("Thoughts/A.md", chosen.reference, chosen.journal), "Journal")
        self.assertEqual(category("Journal/B.md", False, False), "Thoughts")

    def test_daily_opt_in_and_withdrawal(self):
        with TemporaryDirectory() as temp:
            vault = Path(temp).resolve()
            daily = vault / "Journal" / "Daily" / "2026-W50"
            daily.mkdir(parents=True)
            note = daily / "2026-12-10.md"
            other = daily / "2026-12-11.md"
            draft = "---\ntype: journal\nwebsite: false\nwebsite_journal: true\n---\nBody"
            note.write_text(draft)
            other.write_text(draft)
            selection = note_selection.WebsiteSelection(vault)
            self.assertEqual(selection.scan(), {})
            note.write_text(draft.replace("false", "true"))
            self.assertEqual(selection.scan(), {"Journal/2026-12-10.md": note})
            note.write_text(draft)
            self.assertEqual(selection.scan(), {})

    def test_website_selection_changes(self):
        with TemporaryDirectory() as temp:
            root = Path(temp).resolve()
            source = root / "vault"
            source.mkdir()
            private = source / "Hidden.md"
            private.write_text("---\npublic: true\n---\nPersonal")
            trash = source / ".trash"
            trash.mkdir()
            (trash / "Hidden.md").write_text("---\nwebsite: true\n---\nHidden")
            site = root / "content" / "notes"
            (site / "Thoughts").mkdir(parents=True)
            (site / "Thoughts" / "Old.md").write_text("Snapshot")
            selection = note_selection.WebsiteSelection(source)
            refresh = publish_notes.refresh
            note = source / "Example.md"
            builds = []
            with patch.object(publish_notes, "build", lambda _, files: builds.append(dict(files))):
                prior = refresh(site, selection)
                self.assertEqual(builds, [{}])
                note.write_text("---\nwebsite: true\n---\nFirst")
                prior = refresh(site, selection, prior)
                self.assertEqual(builds[-1], {"Thoughts/Example.md": note})
                private.write_text("Still private")
                prior = refresh(site, selection, prior)
                self.assertEqual(len(builds), 2)
                note.write_text("---\nwebsite: true\n---\nRevised")
                prior = refresh(site, selection, prior)
                self.assertEqual(len(builds), 3)
                note.write_text("---\nwebsite: true\nwebsite_reference: true\n---\nRevised")
                prior = refresh(site, selection, prior)
                self.assertEqual(len(builds), 4)
                self.assertEqual(builds[-1], {"Thoughts/Example.md": note})
                note.write_text("---\nwebsite: false\n---\nRevised")
                prior = refresh(site, selection, prior)
                self.assertEqual(builds[-1], {})
                note.write_text("---\nwebsite: true\n---\nAgain")
                prior = refresh(site, selection, prior)
                note.unlink()
                refresh(site, selection, prior)
                self.assertEqual(builds[-1], {})

    def test_empty_selection_expires_pages_and_assets(self):
        with TemporaryDirectory() as temp:
            root = Path(temp)
            output = root / "output"
            for folder, ext in [("pages", "json"), ("assets", "png")]:
                (output / folder).mkdir(parents=True)
                (output / folder / ("1" * 24 + "." + ext)).touch()
            build = publish_notes.build
            queue = root / "pending-translations.json"
            queue.write_text('{"removed": {}}', encoding="utf-8")
            (output / "search.json").write_text('{"removed": {}}', encoding="utf-8")
            with patch.multiple(publish_notes, DIST=output, HISTORY=root / "history.json"):
                build(set(), {})
            self.assertEqual(queue.read_text(encoding="utf-8"), "{}")
            self.assertEqual((output / "notes.mjs").read_text().strip(), "export default {};")
            self.assertEqual((output / "search.json").read_text(), "{}")
            self.assertFalse(list((output / "pages").iterdir()))
            self.assertFalse(list((output / "assets").iterdir()))

    def test_times(self):
        track = publish_notes.track_blocks
        def para(text):
            return dict(type="p",text=text,hash=text)
        before = [para("already here")]
        track(before, [], "first", False)
        self.assertIsNone(before[0]["added"])
        after = [para("already here"),para("new paragraph")]
        track(after, before, "second", True)
        self.assertEqual(after[1]["added"],"second")
        edited = [para("new paragraph updated"),para("already here")]
        track(edited, after, "third", True)
        self.assertEqual((edited[0]["added"],edited[0]["updated"]),("second","third"))
        self.assertIsNone(edited[1]["updated"])


if __name__ == "__main__":
    unittest.main()
