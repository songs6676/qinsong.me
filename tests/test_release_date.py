"""Check the site-wide date separately from note timestamps."""

from datetime import date, datetime, timezone
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from static_assets import WEB, release_day, stamp_release


class ReleaseDateTests(unittest.TestCase):
    def test_beijing_midnight(self):
        self.assertEqual(release_day(datetime(2026, 12, 31, 15, 59, tzinfo=timezone.utc)), date(2026, 12, 31))
        self.assertEqual(release_day(datetime(2026, 12, 31, 16, 0, tzinfo=timezone.utc)), date(2027, 1, 1))

    def test_only_the_homepage_date_changes(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "index.html"
            note = '<time datetime="2026-12-04">4 Dec 2026</time>'
            path.write_bytes((WEB / "index.html").read_bytes() + note.encode())
            stamp_release(path, date(2028, 2, 29))
            stamp_release(path, date(2029, 1, 3))
            final = path.read_text(encoding="utf-8")
            self.assertEqual(final.count('id="release-date"'), 1)
            self.assertIn('datetime="2029-01-03" data-en="3 Jan 2029">2029 年 1 月 3 日</time>', final)
            self.assertTrue(final.endswith(note))
            self.assertNotIn("29 Feb 2028", final)

    def test_invalid_template_is_left_untouched(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "index.html"
            for html in ('<time>Something else</time>', '<time id="release-date"></time>' * 2):
                path.write_text(html, encoding="utf-8")
                with self.assertRaises(ValueError):
                    stamp_release(path, date(2027, 1, 1))
                self.assertEqual(path.read_text(encoding="utf-8"), html)
