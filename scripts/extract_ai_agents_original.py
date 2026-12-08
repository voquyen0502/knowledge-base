"""Extract the Original of AI Agents in Depth from the git history of the `ai-agent-book` repo into a Source
folder for import_book.py (ticket 05, docs/adr/0001-bilingual-book-layout.md). The repo is only read
(`git show HEAD:book-en/<file>`); its working copy holds translations and is never touched.

Each English file is written under the slug of the existing vi chapter (MAPPING, in book order, as in
book-en/build_pdf.sh, plus reference-answers.md). A chapter is written only if it has as many headings
(outside code blocks, H1 title excluded) as its vi page; the others are listed and left out, so the build
(which fails on unequal heading counts) stays green.

The book text is not edited. One scripted, reversible rule:
  E1  Markdown image links `![..](images/x)` -> `![..](./figures/x)` outside code blocks: book-en keeps
      its images in images/, the site book in the shared figures/ (import R4 then makes it ../figures/x).
      Every written page is checked to undo (./figures/ -> images/) to the Original byte for byte.
The book's committed figures/ and cover.jpg are copied into the Source folder, so that
`import_book.py --force` (which replaces everything but vi/) writes them back unchanged.

Usage:
  python scripts/extract_ai_agents_original.py <ai-agent-book repo> <source dir>
  python import_book.py <source dir> ai-agents-in-depth "AI Agents in Depth" --dry-run   # then without --dry-run, --force
"""

import argparse
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from import_book import OUT, _map_prose_lines, split_h1  # noqa: E402

BOOK = OUT / "books" / "ai-agents-in-depth"
ORIGINAL_DIR = "book-en"
# book-en file -> slug of the vi chapter, in book order.
MAPPING = [
    ("introduction.md", "introduction"),
    *[(f"chapter{n}.md", f"chapter-{n:02d}") for n in range(1, 11)],
    ("afterword.md", "afterword"),
    ("reference-answers.md", "reference-answers"),
]

E1 = (re.compile(r"(!\[[^\]]*\]\(\s*<?)images/"), r"\1./figures/")
E1_UNDO = (re.compile(r"(!\[[^\]]*\]\(\s*<?)\./figures/"), r"\1images/")
CODE_BLOCK_RE = re.compile(r"^ {0,3}(```|~~~)[\s\S]*?^ {0,3}\1", re.M)  # as in src/lib/book-model.ts
HEADING_RE = re.compile(r"^ {0,3}#{1,6}(?:[ \t]|$)", re.M)


def figures_links(text, undo=False):
    """E1 (undo=True reverses it)."""
    pattern, sub = E1_UNDO if undo else E1
    return _map_prose_lines(text, lambda line: pattern.sub(sub, line))


def heading_count(markdown):
    """Markdown headings outside code blocks, counted like the book model (src/lib/book-model.ts)."""
    return len(HEADING_RE.findall(CODE_BLOCK_RE.sub("", markdown)))


def git_show(repo, path):
    start = time.perf_counter()
    result = subprocess.run(["git", "-C", str(repo), "show", f"HEAD:{path}"], capture_output=True, check=True)
    print(f"[extract] git show HEAD:{path} took {time.perf_counter() - start:.2f}s")
    return result.stdout.decode("utf-8").replace("\r\n", "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("repo", type=Path, help="the ai-agent-book git repo (read only)")
    parser.add_argument("source_dir", type=Path, help="Source folder to write (must not exist)")
    args = parser.parse_args()
    if args.source_dir.exists():
        raise SystemExit(f"[extract] {args.source_dir} exists; remove it first")
    args.source_dir.mkdir(parents=True)

    paired, left_out = [], []
    for name, slug in MAPPING:
        original = git_show(args.repo, f"{ORIGINAL_DIR}/{name}")
        vi = (BOOK / "vi" / f"{slug}.md").read_text(encoding="utf-8")
        vi_title = re.search(r"^title: (.*)$", vi, re.M).group(1)
        en_title, en_body = split_h1(original)
        en_count, vi_count = heading_count(en_body), heading_count(vi.split("---\n", 2)[2])
        line = f"{ORIGINAL_DIR}/{name} -> {slug}  en {en_count} headings, vi {vi_count}  ({en_title!r} / {vi_title})"
        if en_count != vi_count:
            left_out.append(line)
            continue
        page = figures_links(original)
        if figures_links(page, undo=True) != original:
            raise SystemExit(f"[extract] {name}: E1 does not undo to the Original")
        (args.source_dir / f"{slug}.md").write_text(page, encoding="utf-8", newline="\n")
        paired.append(line)

    shutil.copytree(BOOK / "figures", args.source_dir / "figures")
    shutil.copy2(BOOK / "cover.jpg", args.source_dir / "cover.jpg")
    print(f"paired ({len(paired)}):", *paired, sep="\n  ")
    print(f"left out, heading counts differ ({len(left_out)}):", *left_out, sep="\n  ")


if __name__ == "__main__":
    main()
