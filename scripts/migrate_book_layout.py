"""Move one book from the old flat layout to the bilingual layout (docs/adr/0001-bilingual-book-layout.md).

  books/<slug>/<chapter>.md  ->  books/<slug>/<lang>/<chapter>.md
Images stay in the book folder (books/<slug>/figures/...), shared by both languages. Book text is never
rewritten; the only changes are:
  M  Markdown image links `![..](./x)` -> `![..](../x)` (the chapter moved one folder down).
  H  raw HTML `<img src="./x">` -> `<img src="../../x">`: these are served from public/ by URL, so the
     public copy moves from public/books/<slug>/<chapter>/x to public/books/<slug>/x (shared).
  L  the `lang:` line of the `book:` block in index.md is dropped (the language follows from the folders).
Code blocks are left untouched. Before anything is written (also with --dry-run) every chapter is
checked: undoing M and H must give back the original bytes, and every local image must resolve from the
new location. Any failure exits with code 1 and changes nothing.

Usage (from the repository root):
  python -X utf8 scripts/migrate_book_layout.py <slug> <en|vi> --dry-run   # list every change
  python -X utf8 scripts/migrate_book_layout.py <slug> <en|vi>             # migrate
"""

import argparse
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BOOKS = ROOT / "src" / "content" / "docs" / "books"
PUBLIC_BOOKS = ROOT / "public" / "books"
LANGS = ("en", "vi")

FENCE_RE = re.compile(r"^ {0,3}(`{3,}|~{3,})")
MD_IMG_RE = re.compile(r"(!\[[^\]]*\]\(\s*<?)\./")
MD_IMG_UNDO_RE = re.compile(r"(!\[[^\]]*\]\(\s*<?)\.\./")
RAW_IMG_RE = re.compile(r"(<img\b[^>]*\bsrc=\")\./([^\"]+)")
RAW_IMG_UNDO_RE = re.compile(r"(<img\b[^>]*\bsrc=\")\.\./\.\./")
MD_IMG_REF_RE = re.compile(r"!\[[^\]]*\]\(\s*<?([^)\s>]+)")
LOCAL_REF_RE = re.compile(r"^(?![a-z][a-z0-9+.-]*:|/|#)", re.I)  # not remote, data: or site-absolute


def _map_prose_lines(text, fn):
    """Apply fn to every line outside fenced code blocks; '\\n'-split, so other bytes (\\r) are kept."""
    out, fence = [], None
    for line in text.split("\n"):
        m = FENCE_RE.match(line)
        if fence:
            if m and m.group(1)[0] == fence[0] and len(m.group(1)) >= len(fence):
                fence = None
            out.append(line)
        elif m:
            fence = m.group(1)
            out.append(line)
        else:
            out.append(fn(line))
    return "\n".join(out)


def rewrite_chapter(text):
    """Apply M and H. Returns (new text, [(line number, old, new)], [raw HTML image paths])."""
    raw_images = []

    def rewrite(line):
        raw_images.extend(m.group(2) for m in RAW_IMG_RE.finditer(line))
        return MD_IMG_RE.sub(r"\1../", RAW_IMG_RE.sub(r"\1../../\2", line))

    out = _map_prose_lines(text, rewrite)
    changed = [(n, a, b) for n, (a, b) in enumerate(zip(text.split("\n"), out.split("\n")), 1) if a != b]
    return out, changed, raw_images


def reverse_ok(original, migrated):
    """Undo M and H on the migrated text; True when that gives back the original exactly."""
    undone = _map_prose_lines(migrated, lambda line: MD_IMG_UNDO_RE.sub(r"\1./", RAW_IMG_UNDO_RE.sub(r"\1./", line)))
    return undone.encode("utf-8") == original.encode("utf-8")


def drop_book_lang(index_text):
    """L: index.md without the `lang:` line of its `book:` block; also returns the dropped value."""
    lines, inside, dropped = [], False, None
    for line in index_text.split("\n"):
        if line.startswith("book:"):
            inside = True
        elif inside and line and not line.startswith((" ", "\t")):
            inside = False
        m = re.match(r"^\s+lang:\s*(\S+)\s*$", line) if inside else None
        if m:
            dropped = m.group(1)
            continue
        lines.append(line)
    return "\n".join(lines), dropped


def plan(slug, lang):
    """Every change, checked; raises SystemExit on any problem."""
    book = BOOKS / slug
    if not (book / "index.md").is_file():
        raise SystemExit(f"[migrate] {slug}: no books/{slug}/index.md")
    if any((book / other).exists() for other in LANGS):
        raise SystemExit(f"[migrate] {slug}: already has an en/ or vi/ folder")
    index_text = (book / "index.md").read_bytes().decode("utf-8")
    new_index, declared = drop_book_lang(index_text)
    if declared not in (None, lang):
        raise SystemExit(f"[migrate] {slug}: index.md declares lang {declared}, not {lang}")

    errors, chapters, public_moves = [], [], {}
    for src in sorted(p for p in book.glob("*.md") if p.name != "index.md"):
        text = src.read_bytes().decode("utf-8")
        out, changed, raw_images = rewrite_chapter(text)
        dest = book / lang / src.name
        if not reverse_ok(text, out):
            errors.append(f"{src.name}: reverse check failed (undoing the rewrite does not give the original bytes)")
        refs = []
        _map_prose_lines(out, lambda line: refs.extend(MD_IMG_REF_RE.findall(line)) or line)
        for ref in refs:
            if LOCAL_REF_RE.match(ref) and not (dest.parent / ref).is_file():
                errors.append(f"{src.name}: image {ref} does not resolve from {lang}/")
        for path in raw_images:
            old, new = PUBLIC_BOOKS / slug / src.stem / path, PUBLIC_BOOKS / slug / path
            if not (old.is_file() or new.is_file()):
                errors.append(f"{src.name}: raw HTML image {path} has no copy in public/books/{slug}/{src.stem}/")
            elif old.is_file() and new.is_file() and old.read_bytes() != new.read_bytes():
                errors.append(f"{src.name}: public/books/{slug}/{path} exists with different content")
            elif old.is_file():
                public_moves[old] = new
        chapters.append((src, dest, out, changed))
    if errors:
        print("\n".join(f"FAIL {e}" for e in errors))
        raise SystemExit(1)
    return book, chapters, public_moves, (new_index if declared else None)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("slug")
    parser.add_argument("lang", choices=LANGS)
    parser.add_argument("--dry-run", action="store_true", help="list every change, write nothing")
    args = parser.parse_args()

    book, chapters, public_moves, new_index = plan(args.slug, args.lang)
    rel = lambda p: p.relative_to(ROOT).as_posix()
    for src, dest, _, changed in chapters:
        print(f"move {rel(src)} -> {rel(dest)}")
        for n, a, b in changed:
            print(f"  {src.name}:{n}\n    - {a.strip()[:150]}\n    + {b.strip()[:150]}")
    for old, new in public_moves.items():
        print(f"move {rel(old)} -> {rel(new)}")
    if new_index is not None:
        print(f"edit {rel(book / 'index.md')}: drop book.lang")
    links = sum(len(changed) for *_, changed in chapters)
    summary = (f"{len(chapters)} chapters moved to {args.lang}/, {links} lines with image links rewritten,"
               f" {len(public_moves)} public images moved, reverse check OK")

    if args.dry_run:
        print(f"dry-run: {summary}")
        return
    (book / args.lang).mkdir()
    for src, dest, out, _ in chapters:
        dest.write_bytes(out.encode("utf-8"))
        src.unlink()
    for old, new in public_moves.items():
        new.parent.mkdir(parents=True, exist_ok=True)
        if new.exists():
            old.unlink()
        else:
            old.rename(new)
    for old in public_moves:  # empty public/books/<slug>/<chapter>/... folders left behind
        for parent in old.parents:
            if parent == PUBLIC_BOOKS / args.slug or any(parent.iterdir()):
                break
            parent.rmdir()
    if new_index is not None:
        (book / "index.md").write_bytes(new_index.encode("utf-8"))
    print(f"migrated: {summary}")


if __name__ == "__main__":
    sys.exit(main())
