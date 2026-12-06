"""Convert the MkDocs book sources (docs/) into Starlight content (src/content/docs/).

Book text is never rewritten. The only transforms are:
  R1  first-line H1 -> frontmatter `title` as plain text (`**`, trailing `{.unnumbered}` and outer spaces dropped; line
      removed); pages without H1 take their nav label.
      `sidebar.order` follows the position in mkdocs.yml `nav`.
  R2  a lone `$` followed by a digit (currency, e.g. `$10,000`) -> `\\$`, so remark-math does
      not pair it into a formula. `$...$` / `$$...$$` math is left untouched.
  R3  links to `*.md` pages in `nav` -> directory-style relative URLs (`ch01.md` -> `../ch01/`).
Assets next to pages (figures/, cover.*) are copied as-is. Files referenced by raw HTML
`<img src="./...">` are also copied into public/ so their relative URL keeps working.

Generated output (src/content/docs/, public/books/) is wiped and rebuilt on every run.

Usage:
  python scripts/convert_mkdocs_to_starlight.py --dry-run   # report every change, write nothing
  python scripts/convert_mkdocs_to_starlight.py             # write output
  python scripts/convert_mkdocs_to_starlight.py --verify    # prove output == source modulo R1-R3
"""

import argparse
import json
import posixpath
import re
import shutil
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "docs"
OUT = ROOT / "src" / "content" / "docs"
PUBLIC_OUT = ROOT / "public" / "books"
# Pages that only exist for MkDocs plugins and have no Starlight equivalent.
EXCLUDE = {"tags.md"}

FENCE_RE = re.compile(r"^ {0,3}(`{3,}|~{3,})")
MD_LINK_RE = re.compile(r"\]\(([^)\s#]+\.md)(#[^)\s]*)?\)")
DIR_LINK_RE = re.compile(r"\]\(([^)\s#:]*/)(#[^)\s]*)?\)")
RAW_IMG_RE = re.compile(r"<img\b[^>]*\bsrc=\"(\./[^\"]+)\"")
DOLLAR_DIGIT_ESCAPED_RE = re.compile(r"\\\$(?=\d)")
MATH_HINT_RE = re.compile(r"[\\^_{}=]")


# ---------------------------------------------------------------- nav ----

class _NavLoader(yaml.SafeLoader):
    """SafeLoader that tolerates mkdocs.yml's !ENV and !!python tags (values unused)."""


_NavLoader.add_multi_constructor("!", lambda loader, suffix, node: None)
_NavLoader.add_multi_constructor("tag:yaml.org,2002:python/", lambda loader, suffix, node: None)


def load_nav_pages():
    """Return [(rel_path, title_fallback, order)] in nav order."""
    config = yaml.load((ROOT / "mkdocs.yml").read_text(encoding="utf-8"), Loader=_NavLoader)
    pages = []

    def walk(items, section_label):
        for order, item in enumerate(items):
            if isinstance(item, str):
                pages.append((item, section_label, order))
                continue
            (label, value), = item.items()
            if isinstance(value, str):
                pages.append((value, label, order))
            else:
                walk(value, label)

    walk(config["nav"], None)
    return [p for p in pages if p[0] not in EXCLUDE]


def page_url(rel_path):
    """docs-relative .md path -> site-relative directory URL without leading slash."""
    stem = rel_path[: -len(".md")]
    if stem == "index":
        return ""
    if stem.endswith("/index"):
        return stem[: -len("index")]
    return stem + "/"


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
    from_url = page_url(src_rel)

    def repl(m):
        target = posixpath.normpath(posixpath.join(src_dir, m.group(1)))
        if target not in nav_urls:
            return m.group(0)
        return f"]({relative_url(from_url, nav_urls[target])}{m.group(2) or ''})"

    return MD_LINK_RE.sub(repl, line)


def transform_body(body, src_rel, nav_urls):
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
        out.append(rewrite_links(escape_currency(line), src_rel, nav_urls))
    return "\n".join(out)


def convert(src_rel, fallback_title, order, nav_urls):
    text = read_source(SRC / src_rel)
    if text.startswith("---\n"):
        raise SystemExit(f"[convert] {src_rel}: source frontmatter is not supported yet")
    title, body = split_h1(text)
    if title is None:
        if not fallback_title:
            raise SystemExit(f"[convert] {src_rel}: no H1 and no nav label for title")
        title = fallback_title
    front = f"---\ntitle: {json.dumps(title, ensure_ascii=False)}\nsidebar:\n  order: {order}\n---\n"
    return front + transform_body(body, src_rel, nav_urls)


# -------------------------------------------------------------- verify ----

def invert(output, src_rel, nav_urls):
    """Undo R1-R3 on an output file; returns (title, reconstructed_body_without_h1)."""
    m = re.match(r"---\ntitle: (.*)\nsidebar:\n  order: \d+\n---\n", output)
    if not m:
        raise ValueError("unexpected frontmatter")
    title = json.loads(m.group(1))
    body = output[m.end():]
    body = DOLLAR_DIGIT_ESCAPED_RE.sub("$", body)

    url_to_rel = {url: rel for rel, url in nav_urls.items()}
    src_dir = posixpath.dirname(src_rel)
    from_url = page_url(src_rel)

    def repl(m):
        target_url = posixpath.normpath(posixpath.join(from_url or ".", m.group(1)))
        target_url = "" if target_url == "." else target_url + "/"
        if target_url not in url_to_rel:
            return m.group(0)
        rel = posixpath.relpath(url_to_rel[target_url], src_dir or ".")
        return f"]({rel}{m.group(2) or ''})"

    return title, DIR_LINK_RE.sub(repl, body)


def verify(pages, nav_urls):
    failures = 0
    for src_rel, fallback, order in pages:
        src = read_source(SRC / src_rel)
        out_path = OUT / src_rel
        if not out_path.exists():
            print(f"FAIL {src_rel}: output missing")
            failures += 1
            continue
        output = out_path.read_text(encoding="utf-8")
        if output != convert(src_rel, fallback, order, nav_urls):
            print(f"FAIL {src_rel}: output differs from a fresh conversion (edited by hand?)")
            failures += 1
        # Guard: inverse must be unambiguous on the source itself.
        if DOLLAR_DIGIT_ESCAPED_RE.search(src):
            print(f"FAIL {src_rel}: source already contains '\\$<digit>', R2 not invertible")
            failures += 1
        title, body = invert(output, src_rel, nav_urls)
        src_title, src_rest = split_h1(src)
        h1_ok = src_title == title and src_rest == body
        if not (h1_ok or (src_title is None and src == body)):
            print(f"FAIL {src_rel}: reconstructed text differs from source")
            failures += 1
    print(f"verify: {len(pages) - failures}/{len(pages)} pages OK" if not failures else f"verify: {failures} failure(s)")
    return failures == 0


# ---------------------------------------------------------------- main ----

def copy_assets(pages, dry_run):
    page_dirs = sorted({posixpath.dirname(rel) for rel, _, _ in pages} - {""})
    for rel_dir in page_dirs:
        for entry in sorted((SRC / rel_dir).iterdir()):
            rel_entry = f"{rel_dir}/{entry.name}"
            if entry.suffix == ".md" or (entry.is_dir() and rel_entry in page_dirs):
                continue
            print(f"  copy  {rel_entry}{'/' if entry.is_dir() else ''}")
            if dry_run:
                continue
            dest = OUT / rel_entry
            if entry.is_dir():
                shutil.copytree(entry, dest)
            else:
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(entry, dest)


def copy_raw_html_assets(src_rel, text, dry_run):
    for src in RAW_IMG_RE.findall(text):
        asset = posixpath.normpath(posixpath.join(posixpath.dirname(src_rel), src))
        dest_rel = posixpath.normpath(posixpath.join(page_url(src_rel), src))
        print(f"  public {asset} -> public/{dest_rel}")
        if dry_run:
            continue
        if not dest_rel.startswith("books/"):
            raise SystemExit(f"[convert] {src_rel}: raw asset {src} would land outside public/books/")
        dest = ROOT / "public" / dest_rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(SRC / asset, dest)


def report_changes(src_rel, src, output):
    title, src_body = split_h1(src)
    out_body = output.split("---\n", 2)[2]
    first_line = 2 if title is not None else 1
    for n, (a, b) in enumerate(zip(src_body.split("\n"), out_body.split("\n")), start=first_line):
        if a != b:
            print(f"  {src_rel}:{n}\n    - {a.strip()[:150]}\n    + {b.strip()[:150]}")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--dry-run", action="store_true")
    group.add_argument("--verify", action="store_true")
    args = parser.parse_args()

    pages = load_nav_pages()
    nav_urls = {rel: page_url(rel) for rel, _, _ in pages}

    if args.verify:
        sys.exit(0 if verify(pages, nav_urls) else 1)

    if not args.dry_run:
        for generated in (OUT, PUBLIC_OUT):
            if generated.exists():
                shutil.rmtree(generated)

    for src_rel, fallback, order in pages:
        src = read_source(SRC / src_rel)
        output = convert(src_rel, fallback, order, nav_urls)
        print(f"page  {src_rel}  (order {order})")
        if args.dry_run:
            report_changes(src_rel, src, output)
        else:
            dest = OUT / src_rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(output, encoding="utf-8", newline="\n")
        copy_raw_html_assets(src_rel, src, args.dry_run)

    copy_assets(pages, args.dry_run)
    print(f"{'dry-run' if args.dry_run else 'wrote'}: {len(pages)} pages")


if __name__ == "__main__":
    main()
