"""Import a book (a folder of Markdown files) into the wiki as its Original (docs/adr/0001-bilingual-book-layout.md):
  <source>/index.md    -> src/content/docs/books/<slug>/index.md     (book page, generated if missing)
  <source>/<page>.md   -> src/content/docs/books/<slug>/en/<page>.md (chapters)
  <source>/figures/... -> src/content/docs/books/<slug>/figures/...  (shared by en/ and vi/)
Import does not translate.

Book text is never rewritten. The only transforms are:
  R1  first-line H1 -> frontmatter `title` as plain text (`**`, trailing `{.unnumbered}` and outer
      spaces dropped; line removed); pages without H1 take the file name (index.md: the book title).
      `sidebar.order` follows the file-name order, index.md first; a chapter that already has a
      Translation (vi/<page>.md, same file name) takes the order of its vi page instead.
  R2  a lone `$` followed by a digit (currency, e.g. `$10,000`) -> `\\$`, so remark-math does not
      pair it into a formula. `$...$` / `$$...$$` math is left untouched. Sources that escape `$`
      themselves are kept as they are. --keep-dollars skips R2 for the whole book: use it for MinerU
      output (scripts/pdf_to_source.py), which escapes currency itself and writes math with spaces
      between tokens (`$6 4 ,$`) that R2 would mistake for currency.
  R3  links to other `*.md` pages of the book -> directory-style relative URLs (`ch01.md` -> `../ch01/`).
  R4  chapters only (they sit one folder below the shared images): Markdown image links `![..](./x)` ->
      `![..](../x)`, raw HTML `<img src="./x">` -> `<img src="../../x">`. Code blocks are left as is.
Every other file/folder next to the pages (figures/, cover.*) is copied as-is to the book folder. Files
referenced by raw HTML `<img src="./...">` are also copied to public/books/<slug>/ (served by URL).
Before writing, every page is inverted back (undo R1-R4) and compared with its source; any difference
aborts with exit code 1.

Image links must point at files inside the source folder (e.g. `./figures/x.png`): missing ones are
listed and abort the import (also with --dry-run) before anything is written.

Usage:
  python import_book.py <source_dir> <slug> "<Book title>" --dry-run   # report every change
  python import_book.py <source_dir> <slug> "<Book title>"             # write the book
  python import_book.py <source_dir> <slug> "<Book title>" --force     # replace an existing book
The book appears in the sidebar and on the shelf automatically. Describe it in the `book:` block of
src/content/docs/books/<slug>/index.md (author, year, cover, description, topics, order; see
src/content.config.ts); --force keeps an existing `book:` block and the Translation (vi/).
"""

import argparse
import json
import posixpath
import re
import shutil
import sys
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "src" / "content" / "docs"
SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")

FENCE_RE = re.compile(r"^ {0,3}(`{3,}|~{3,})")
MD_LINK_RE = re.compile(r"\]\(([^)\s#]+\.md)(#[^)\s]*)?\)")
DIR_LINK_RE = re.compile(r"\]\(([^)\s#:]*/)(#[^)\s]*)?\)")
RAW_IMG_RE = re.compile(r"<img\b[^>]*\bsrc=\"(\./[^\"]+)\"")
UP_IMG_RES = (  # R4 (chapter images one folder up) and its undo
    (re.compile(r"(!\[[^\]]*\]\(\s*<?)\./"), r"\1../", re.compile(r"(!\[[^\]]*\]\(\s*<?)\.\./"), r"\1./"),
    (re.compile(r"(<img\b[^>]*\bsrc=\")\./"), r"\1../../", re.compile(r"(<img\b[^>]*\bsrc=\")\.\./\.\./"), r"\1./"),
)
MD_IMG_RE = re.compile(r"!\[[^\]]*\]\(\s*<?([^)\s>]+)")
DOLLAR_DIGIT_ESCAPED_RE = re.compile(r"\\\$(?=\d)")
MATH_HINT_RE = re.compile(r"[\\^_{}=]")

SRC = None  # source folder, set in main(); page paths below are source-side "books/<slug>/<file>.md"
LANG = "en"  # import writes the Original


def book_nav_urls(slug, names):
    """Source-side page path -> site URL of the written page: index.md at book level, chapters in en/."""
    return {f"books/{slug}/{n}": f"books/{slug}/" if n == "index.md" else f"books/{slug}/{LANG}/{n[:-3]}/" for n in names}


def dest_rel(src_rel):
    """Source-side page path -> docs-relative path it is written to."""
    head, name = posixpath.split(src_rel)
    return src_rel if name == "index.md" else f"{head}/{LANG}/{name}"


# ---------------------------------------------------------- transforms ----

def relative_url(from_url, to_url):
    rel = posixpath.relpath(to_url or ".", from_url or ".")
    return "./" if rel == "." else rel + "/"


# ---------------------------------------------------------- transforms ----

def read_source(path):
    text = path.read_text(encoding="utf-8-sig")
    return text.replace("\r\n", "\n")


def h1_to_title(h1_text):
    """Starlight titles are plain text: drop `**` bold markers, a trailing Pandoc attribute
    block such as `{.unnumbered}`, and surrounding spaces."""
    return re.sub(r"\s*\{[.#][^{}]*\}\s*$", "", h1_text.replace("**", "")).strip()


def split_h1(body):
    """R1: return (title, rest) if the body starts with an H1, else (None, body)."""
    first, sep, rest = body.partition("\n")
    if first.startswith("# "):
        return h1_to_title(first[2:]), rest
    return None, body


def _outside_code(line):
    """Yield (start, end) spans of `line` that are not inside inline code."""
    pos = 0
    for m in re.finditer(r"`+", line):
        if m.start() < pos:
            continue
        close = line.find(m.group(0), m.end())
        if close == -1:
            continue
        yield pos, m.start()
        pos = close + len(m.group(0))
    yield pos, len(line)


def _is_math(content):
    return bool(MATH_HINT_RE.search(content)) or (content and " " not in content.strip() and len(content) <= 20)


def escape_currency(line):
    """R2: escape lone `$` followed by a digit; keep paired $...$ math intact."""
    dollars = []
    for start, end in _outside_code(line):
        segment = line[start:end]
        i = 0
        while i < len(segment):
            if segment[i] == "\\":
                i += 2
                continue
            if segment.startswith("$$", i):
                close = segment.find("$$", i + 2)
                i = len(segment) if close == -1 else close + 2
                continue
            if segment[i] == "$":
                dollars.append(start + i)
            i += 1

    escape_at = []
    i = 0
    while i < len(dollars):
        if i + 1 < len(dollars) and _is_math(line[dollars[i] + 1 : dollars[i + 1]]):
            i += 2
            continue
        pos = dollars[i]
        if pos + 1 < len(line) and line[pos + 1].isdigit():
            escape_at.append(pos)
        i += 1

    for pos in reversed(escape_at):
        line = line[:pos] + "\\" + line[pos:]
    return line


def rewrite_links(line, src_rel, nav_urls):
    """R3: `foo.md` links to nav pages -> directory URLs relative to the page URL."""
    src_dir = posixpath.dirname(src_rel)
    from_url = nav_urls[src_rel]

    def repl(m):
        target = posixpath.normpath(posixpath.join(src_dir, m.group(1)))
        if target not in nav_urls:
            return m.group(0)
        return f"]({relative_url(from_url, nav_urls[target])}{m.group(2) or ''})"

    return MD_LINK_RE.sub(repl, line)


def _map_prose_lines(text, fn):
    """Apply fn to every line outside fenced code blocks."""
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


def images_up(body, undo=False):
    """R4 on a chapter body (undo=True reverses it)."""
    def fn(line):
        for do_re, do_sub, undo_re, undo_sub in UP_IMG_RES:
            line = undo_re.sub(undo_sub, line) if undo else do_re.sub(do_sub, line)
        return line
    return _map_prose_lines(body, fn)


def transform_body(body, src_rel, nav_urls, escape=True):
    out, in_fence, fence, in_display = [], False, "", False
    for line in body.split("\n"):
        m = FENCE_RE.match(line)
        if in_fence:
            if m and m.group(1)[0] == fence[0] and len(m.group(1)) >= len(fence):
                in_fence = False
            out.append(line)
            continue
        if m:
            in_fence, fence = True, m.group(1)
            out.append(line)
            continue
        stripped = line.strip()
        if stripped.startswith("$$") and stripped.count("$$") == 1:
            in_display = not in_display
            out.append(line)
            continue
        if in_display:
            out.append(line)
            continue
        out.append(rewrite_links(escape_currency(line) if escape else line, src_rel, nav_urls))
    return "\n".join(out)




def is_chapter(src_rel):
    return posixpath.basename(src_rel) != "index.md"


def convert(src_path, src_rel, fallback_title, order, nav_urls, escape=True):
    text = read_source(src_path)
    if text.startswith("---\n"):
        raise SystemExit(f"[import] {src_path.name}: source frontmatter is not supported")
    return text, convert_text(text, src_rel, fallback_title, order, nav_urls, escape)


def convert_text(text, src_rel, fallback_title, order, nav_urls, escape=True):
    """R1-R4 on one page's source text; returns the page as written."""
    title, body = split_h1(text)
    if title is None:
        title = fallback_title
    front = f"---\ntitle: {json.dumps(title, ensure_ascii=False)}\nsidebar:\n  order: {order}\n---\n"
    body = transform_body(body, src_rel, nav_urls, escape)
    return front + (images_up(body) if is_chapter(src_rel) else body)


def invert(output, src_rel, nav_urls, unescape=True):
    """Undo R1-R4 on an output file; returns (title, reconstructed_body_without_h1). unescape=False
    when R2 added no escape (the source escaped its own `$`)."""
    m = re.match(r"---\ntitle: (.*)\nsidebar:\n  order: \d+\n---\n", output)
    if not m:
        raise ValueError("unexpected frontmatter")
    title = json.loads(m.group(1))
    body = output[m.end():]
    if is_chapter(src_rel):
        body = images_up(body, undo=True)
    if unescape:
        body = DOLLAR_DIGIT_ESCAPED_RE.sub("$", body)

    url_to_rel = {url: rel for rel, url in nav_urls.items()}
    src_dir = posixpath.dirname(src_rel)
    from_url = nav_urls[src_rel]

    def repl(m):
        target_url = posixpath.normpath(posixpath.join(from_url or ".", m.group(1)))
        target_url = "" if target_url == "." else target_url + "/"
        if target_url not in url_to_rel:
            return m.group(0)
        rel = posixpath.relpath(url_to_rel[target_url], src_dir or ".")
        return f"]({rel}{m.group(2) or ''})"

    return title, DIR_LINK_RE.sub(repl, body)


def roundtrip_ok(src, output, src_rel, nav_urls, escape=True):
    """Undo R1-R4 on the output and compare with the source text."""
    # A source that already escapes `$` (e.g. MinerU) is fine if R2 added nothing to it; if it also
    # has unescaped currency, the escapes R2 added cannot be told apart from the source's own.
    pre_escaped = len(DOLLAR_DIGIT_ESCAPED_RE.findall(src))
    if escape and pre_escaped and len(DOLLAR_DIGIT_ESCAPED_RE.findall(output)) != pre_escaped:
        print(f"FAIL {src_rel}: source mixes '\\$<digit>' with unescaped currency, R2 not invertible"
              " (MinerU output: use --keep-dollars)")
        return False
    title, body = invert(output, src_rel, nav_urls, unescape=escape and not pre_escaped)
    src_title, src_rest = split_h1(src)
    if (src_title == title and src_rest == body) or (src_title is None and src == body):
        return True
    print(f"FAIL {src_rel}: reconstructed text differs from source")
    return False


def copy_raw_html_assets(src_rel, text, dry_run):
    for src in RAW_IMG_RE.findall(text):
        asset = posixpath.normpath(posixpath.join(posixpath.dirname(src_rel), src))  # shared by en/ and vi/
        print(f"  public {asset} -> public/{asset}")
        if dry_run:
            continue
        if not asset.startswith("books/"):
            raise SystemExit(f"[convert] {src_rel}: raw asset {src} would land outside public/books/")
        dest = ROOT / "public" / asset
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(SRC / posixpath.relpath(asset, posixpath.dirname(src_rel)), dest)


def missing_images(path, text):
    """Local image paths referenced by a source page (Markdown or raw <img>) that do not exist."""
    missing, fence = [], None
    for n, line in enumerate(text.split("\n"), start=1):
        m = FENCE_RE.match(line)
        if m and (fence is None or m.group(1).startswith(fence)):
            fence = None if fence else m.group(1)[:3]
            continue
        if fence:
            continue
        for ref in MD_IMG_RE.findall(line) + RAW_IMG_RE.findall(line):
            if re.match(r"^[a-z][a-z0-9+.-]*:|^/", ref, re.I):  # remote, data: or site-absolute
                continue
            if not (path.parent / unquote(ref)).is_file():
                missing.append(f"{path.name}:{n}: {ref}")
    return missing


def report_changes(src_rel, src, output):
    title, src_body = split_h1(src)
    out_body = output.split("---\n", 2)[2]
    first_line = 2 if title is not None else 1
    for n, (a, b) in enumerate(zip(src_body.split("\n"), out_body.split("\n")), start=first_line):
        if a != b:
            print(f"  {src_rel}:{n}\n    - {a.strip()[:150]}\n    + {b.strip()[:150]}")


def existing_book_block(index_path):
    """The `book:` frontmatter block (with its indented lines) of an existing index.md, or ''."""
    if not index_path.exists():
        return ""
    front = index_path.read_text(encoding="utf-8").split("---\n")[1]
    lines, inside = [], False
    for line in front.splitlines(keepends=True):
        if line.startswith("book:"):
            inside = True
        elif inside and not line.startswith((" ", "\t")):
            break
        if inside:
            lines.append(line)
    return "".join(lines)


def translation_order(dest_dir, name):
    """`sidebar.order` of the Translation of chapter `name` (dest_dir/vi/<name>), or None if it has none."""
    page = dest_dir / "vi" / name
    if not page.exists():
        return None
    m = re.search(r"^sidebar:\n  order: (\d+)$", page.read_text(encoding="utf-8").split("---\n")[1], re.M)
    if not m:
        raise SystemExit(f"[import] {page}: no sidebar.order in its frontmatter")
    return int(m.group(1))


def main():
    global SRC
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("source_dir", type=Path)
    parser.add_argument("slug", help="URL name, e.g. release-it")
    parser.add_argument("title", help="book title shown in the sidebar and search")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--dry-run", action="store_true")
    group.add_argument("--force", action="store_true", help="replace the book if it already exists")
    parser.add_argument("--keep-dollars", action="store_true", help="skip R2: the source escapes its own currency (MinerU)")
    args = parser.parse_args()

    SRC = args.source_dir.resolve()
    if not SRC.is_dir():
        raise SystemExit(f"[import] not a folder: {SRC}")
    if not SLUG_RE.match(args.slug):
        raise SystemExit(f"[import] slug must be lowercase-with-dashes: {args.slug!r}")
    dest_dir = OUT / "books" / args.slug
    if dest_dir.exists() and not (args.force or args.dry_run):
        raise SystemExit(f"[import] {dest_dir.relative_to(ROOT)} exists; use --force to replace it")

    files = sorted(p for p in SRC.glob("*.md") if p.name != "index.md")
    if not files:
        raise SystemExit(f"[import] no .md files in {SRC}")
    index = SRC / "index.md"
    # index.md first (empty book index when the source has none), then pages by file name.
    pages = [(index if index.exists() else None, "index.md", args.title)]
    pages += [(p, p.name, p.stem) for p in files]
    nav_urls = book_nav_urls(args.slug, [name for _, name, _ in pages])

    outputs = []
    for order, (path, name, fallback) in enumerate(pages):
        src_rel = f"books/{args.slug}/{name}"
        if path is None:
            outputs.append((src_rel, "", f"---\ntitle: {json.dumps(args.title, ensure_ascii=False)}\nsidebar:\n  order: 0\n---\n", None))
            continue
        vi_order = translation_order(dest_dir, name)
        src, output = convert(path, src_rel, fallback, order if vi_order is None else vi_order, nav_urls, not args.keep_dollars)
        outputs.append((src_rel, src, output, path))

    if not all(roundtrip_ok(src, out, rel, nav_urls, not args.keep_dollars) for rel, src, out, path in outputs if path):
        sys.exit(1)

    missing = [m for _, src, _, path in outputs if path for m in missing_images(path, src)]
    if missing:
        print(f"[import] {len(missing)} image(s) not found next to the pages:", *missing, sep="\n  ", file=sys.stderr)
        sys.exit(1)

    # Keep the shelf metadata (`book:` block of index.md) across --force re-imports.
    book_block = existing_book_block(dest_dir / "index.md")
    if book_block:
        src_rel, src, output, path = outputs[0]
        outputs[0] = (src_rel, src, output.replace("\n---\n", "\n" + book_block + "---\n", 1), path)

    if not args.dry_run and dest_dir.exists():  # --force: replace all but the Translation
        for entry in dest_dir.iterdir():
            if entry.name != "vi":
                shutil.rmtree(entry) if entry.is_dir() else entry.unlink()
    for src_rel, src, output, path in outputs:
        print(f"page  {dest_rel(src_rel)}{'  (generated)' if path is None else ''}")
        if args.dry_run:
            if path:
                report_changes(src_rel, src, output)
        else:
            dest = OUT / dest_rel(src_rel)
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(output, encoding="utf-8", newline="\n")
        if path:
            copy_raw_html_assets(src_rel, src, args.dry_run)

    for entry in sorted(SRC.iterdir()):
        if entry.suffix == ".md":
            continue
        print(f"  copy  {entry.name}{'/' if entry.is_dir() else ''}")
        if args.dry_run:
            continue
        if entry.is_dir():
            shutil.copytree(entry, dest_dir / entry.name)
        else:
            shutil.copy2(entry, dest_dir / entry.name)

    print(f"{'dry-run' if args.dry_run else 'wrote'}: {len(outputs)} pages, round-trip check OK")
    if not args.dry_run and not book_block:
        print(f"\nNext: add a `book:` block (author, year, cover, ...) to {(dest_dir / 'index.md').relative_to(ROOT)}")


if __name__ == "__main__":
    main()
