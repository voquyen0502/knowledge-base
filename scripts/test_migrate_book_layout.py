"""Tests of the reversible image-link rewrite of migrate_book_layout.py.
Run: python -X utf8 -m unittest discover -s scripts -p "test_*.py"
"""

import unittest

from migrate_book_layout import reverse_ok, rewrite_chapter

CHAPTER = (
    "---\ntitle: \"Ch\"\n---\n"
    "Text ![](./figures/07/a.jpg) and ![alt](./figures/07/b.png \"t\").\r\n"
    "<td><img src=\"./figures/06/c.jpg\"/> Tool</td>\n"
    "A [link](../ch02/) and a ![remote](https://x/y.png).\n"
    "```\n![](./figures/in-code.png)\n```\n"
)


class RewriteChapter(unittest.TestCase):
    def test_image_links_point_one_folder_up_and_raw_html_images_at_the_book_url(self):
        out, changed_lines, raw_images = rewrite_chapter(CHAPTER)
        self.assertIn("![](../figures/07/a.jpg) and ![alt](../figures/07/b.png \"t\").\r\n", out)
        self.assertIn("<img src=\"../../figures/06/c.jpg\"/>", out)
        self.assertIn("[link](../ch02/)", out)  # chapter links move with the chapters
        self.assertIn("```\n![](./figures/in-code.png)\n```", out)  # code is text
        self.assertEqual([n for n, _, _ in changed_lines], [4, 5])
        self.assertEqual(raw_images, ["figures/06/c.jpg"])

    def test_reverse_check_passes_when_undoing_the_rewrite_gives_the_same_bytes(self):
        self.assertTrue(reverse_ok(CHAPTER, rewrite_chapter(CHAPTER)[0]))

    def test_reverse_check_fails_when_the_source_already_used_the_rewritten_form(self):
        source = "![](./figures/a.png) ![](../figures/b.png)\n"
        self.assertFalse(reverse_ok(source, rewrite_chapter(source)[0]))


if __name__ == "__main__":
    unittest.main()
