"""Tests of import_book.py writing the bilingual layout (chapters in en/, shared images at book level).
Run: python -X utf8 -m unittest discover -s scripts -p "test_*.py"
"""

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from import_book import book_nav_urls, convert_text, roundtrip_ok, translation_order  # noqa: E402

NAV = book_nav_urls("demo", ["index.md", "01-intro.md", "02-next.md"])
CHAPTER = (
    "# Intro\n"
    "See ![](./figures/01/a.jpg) and ![t](<./figures/01/b c.png>).\n"
    "<td><img src=\"./figures/01/c.jpg\"/></td>\n"
    "Next: [chapter 2](02-next.md#top), ![remote](https://x/y.png)\n"
    "```\n![](./figures/in-code.png)\n```\n"
)


class ImportWritesEn(unittest.TestCase):
    def test_chapters_go_to_en_and_the_book_page_stays_at_book_level(self):
        self.assertEqual(NAV["books/demo/index.md"], "books/demo/")
        self.assertEqual(NAV["books/demo/01-intro.md"], "books/demo/en/01-intro/")

    def test_chapter_image_links_point_one_folder_up_and_chapter_links_stay_siblings(self):
        out = convert_text(CHAPTER, "books/demo/01-intro.md", "01-intro", 1, NAV)
        self.assertEqual(
            out,
            "---\ntitle: \"Intro\"\nsidebar:\n  order: 1\n---\n"
            "See ![](../figures/01/a.jpg) and ![t](<../figures/01/b c.png>).\n"
            "<td><img src=\"../../figures/01/c.jpg\"/></td>\n"
            "Next: [chapter 2](../02-next/#top), ![remote](https://x/y.png)\n"
            "```\n![](./figures/in-code.png)\n```\n",
        )
        self.assertTrue(roundtrip_ok(CHAPTER, out, "books/demo/01-intro.md", NAV))

    def test_book_page_links_reach_chapters_in_en_and_its_images_are_not_moved(self):
        index = "Start at [the intro](01-intro.md). ![](./cover.jpg)\n"
        out = convert_text(index, "books/demo/index.md", "Demo", 0, NAV)
        self.assertTrue(out.endswith("Start at [the intro](en/01-intro/). ![](./cover.jpg)\n"))
        self.assertTrue(roundtrip_ok(index, out, "books/demo/index.md", NAV))

    def test_round_trip_fails_when_a_chapter_already_links_images_one_folder_up(self):
        source = "![](./figures/a.png) ![](../figures/b.png)\n"
        out = convert_text(source, "books/demo/01-intro.md", "01-intro", 1, NAV)
        self.assertFalse(roundtrip_ok(source, out, "books/demo/01-intro.md", NAV))


class ImportKeepsTranslationOrder(unittest.TestCase):
    def test_a_chapter_with_a_translation_takes_the_sidebar_order_of_its_vi_page(self):
        with tempfile.TemporaryDirectory() as tmp:
            vi = Path(tmp) / "vi"
            vi.mkdir()
            (vi / "introduction.md").write_text('---\ntitle: "Mở đầu"\nsidebar:\n  order: 1\n---\n\nText\n', encoding="utf-8")
            self.assertEqual(translation_order(Path(tmp), "introduction.md"), 1)
            self.assertIsNone(translation_order(Path(tmp), "afterword.md"))


if __name__ == "__main__":
    unittest.main()
