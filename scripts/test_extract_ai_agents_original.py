"""Tests of extract_ai_agents_original.py (Original of AI Agents in Depth -> Source folder for import_book.py).
Run: python -X utf8 -m unittest discover -s scripts -p "test_*.py"
"""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from extract_ai_agents_original import figures_links, heading_count  # noqa: E402

ORIGINAL = (
    "# Title\n"
    "![Figure 1-1: Loop](images/fig1-1.svg)\n"
    "> ![Figure 1-3: Quoted](images/fig1-3.svg)\n"
    "Text about images/ folder and [a link](images/x.svg).\n"
    "```\n![](images/in-code.svg)\n```\n"
)


class FiguresLinks(unittest.TestCase):
    def test_image_links_point_at_the_shared_figures_folder_outside_code(self):
        self.assertEqual(
            figures_links(ORIGINAL),
            "# Title\n"
            "![Figure 1-1: Loop](./figures/fig1-1.svg)\n"
            "> ![Figure 1-3: Quoted](./figures/fig1-3.svg)\n"
            "Text about images/ folder and [a link](images/x.svg).\n"
            "```\n![](images/in-code.svg)\n```\n",
        )

    def test_undo_gives_back_the_original_byte_for_byte(self):
        self.assertEqual(figures_links(figures_links(ORIGINAL), undo=True), ORIGINAL)


class HeadingCount(unittest.TestCase):
    def test_counts_atx_headings_outside_code_blocks(self):
        text = "## A\ntext #not\n```\n# comment\n```\n### B\n####### seven\n#hashtag\n~~~\n## in tilde\n~~~\n"
        self.assertEqual(heading_count(text), 2)


if __name__ == "__main__":
    unittest.main()
