"""Add a book to the library from a PDF, step by step: ./add-book "book.pdf"

Guesses everything it can and asks to confirm (Enter keeps the value in brackets):
  - chapters: from the PDF bookmarks; "Part …" bookmarks are split into their chapters, and the
    cover, contents, index and part title pages are left out;
  - title, author and year: from the PDF metadata, the file name and the copyright page;
  - language (vi/en): from the text, for MinerU's OCR.
Then converts the chapters with MinerU (scripts/pdf_to_source.py, cached), stops so the result can
be reviewed, imports it with import_book.py (chapters in books/<slug>/en/, no translation) and writes
the `book:` block (author, year, description, cover, shelf position) into the book's index.md.

The work folder (converted source, MinerU cache) lives outside the repository, in
~/.cache/knowledge-base/<slug>/. MINERU_API_TOKEN comes from .env (see .env.example).
"""

import json
import logging
import os
import re
import subprocess
import sys
from pathlib import Path

from pypdf import PdfReader

import pdf_to_source as p2s

ROOT = Path(__file__).resolve().parent.parent
BOOKS = ROOT / "src" / "content" / "docs" / "books"
WORK = Path.home() / ".cache" / "knowledge-base"
SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")

SPLIT = re.compile(r"^(part|phần)\b", re.I)
SKIP = re.compile(
    r"^(cover|front cover|back cover|title page|half title|copyright( page)?|(brief |table of )?contents|index"
    r"|also by\b.*|praise for\b.*|other books\b.*|bìa|trang bìa|mục lục|chỉ mục|bản quyền)$",
    re.I,
)
PART_PAGE_MAX = 2  # a "Part …" bookmark this short is just the part's title page
FILE_NOISE = re.compile(r"\s*[(\[][^)\]]*[)\]]")  # "( PDFDrive )", "[z-lib.org]"…
VI_CHARS = re.compile(r"[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]", re.I)
MINERU_LANGUAGE = {"en": "en", "vi": "latin"}


def ask(question, default=""):
    answer = input(f"{question} [{default}]: " if default else f"{question}: ").strip()
    return answer or default


def confirm(question):
    return ask(f"{question} (Y/n)", "Y").lower() in ("y", "yes", "c", "có")


def ranges(numbers):
    """{1, 2, 3, 5} -> '1-3,5'."""
    out, numbers = [], sorted(numbers)
    for n in numbers:
        if out and n == out[-1][1] + 1:
            out[-1][1] = n
        else:
            out.append([n, n])
    return ",".join(f"{a}-{b}" if a != b else str(a) for a, b in out)


def guess_title(reader, pdf):
    """(title, subtitle) from the metadata title, else from the file name."""
    meta = (reader.metadata.title or "").strip() if reader.metadata else ""
    name = FILE_NOISE.sub("", pdf.stem).replace("_", ":").strip()
    title, _, subtitle = (meta or name).partition(":")
    if meta and name.startswith(meta):  # file name often carries the subtitle the metadata lacks
        subtitle = name[len(meta) :].lstrip(": ")
    return title.strip(), subtitle.strip()


def guess_year(reader):
    for page in reader.pages[:15]:
        years = re.findall(r"(?:©|Copyright)\D{0,20}((?:19|20)\d\d)", page.extract_text() or "")
        if years:
            return max(years)
    return ""


def guess_lang(reader, chapters):
    sample = "".join((reader.pages[start].extract_text() or "") for _, start, _ in chapters[len(chapters) // 3 :][:3])
    return "vi" if len(VI_CHARS.findall(sample)) > 0.01 * max(1, len(sample)) else "en"


def save_cover(reader, book_dir):
    """The largest JPEG/PNG on the first page as book_dir/cover.<ext>, or None."""
    try:
        images = [i for i in reader.pages[0].images if Path(i.name).suffix.lower() in (".jpg", ".jpeg", ".png")]
    except Exception as error:  # broken or exotic image streams: the book just gets a typographic cover
        logging.warning("cover image not extracted (%s: %s)", type(error).__name__, error)
        return None
    if not images:
        return None
    image = max(images, key=lambda i: len(i.data))
    target = book_dir / f"cover{Path(image.name).suffix.lower().replace('.jpeg', '.jpg')}"
    target.write_bytes(image.data)
    return target.name


def next_shelf_order():
    orders = [int(m) for f in BOOKS.glob("*/index.md") for m in re.findall(r"^  order: (\d+)$", f.read_text(encoding="utf-8"), re.M)]
    return max(orders, default=0) + 1


def write_book_block(index, meta):
    """Add the `book:` frontmatter block, unless index.md (kept by --force) already has one."""
    text = index.read_text(encoding="utf-8")
    if re.search(r"^book:", text, re.M):
        print("  index.md already has a book: block; left as is")
        return
    lines = ["book:"] + [f"  {key}: {value}" for key, value in meta.items() if value not in ("", None)]
    head, sep, rest = text.partition("\n---\n")
    index.write_text(head + "\n" + "\n".join(lines) + sep + rest, encoding="utf-8", newline="\n")


def main():
    if len(sys.argv) != 2:
        raise SystemExit('Usage: ./add-book "book.pdf"')
    pdf = Path(sys.argv[1])
    p2s.load_env_file(p2s.ENV_FILE)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    logging.getLogger("pypdf").setLevel(logging.ERROR)  # font-encoding chatter

    reader = PdfReader(pdf)
    chapters = p2s.outline_chapters(reader, 1, SPLIT)
    if not chapters:
        raise SystemExit(f"{pdf.name} has no bookmarks, so chapters cannot be found (use scripts/pdf_to_source.py).")
    keep = {
        n
        for n, (title, start, end) in enumerate(chapters, 1)
        if not SKIP.match(title) and not (SPLIT.match(title) and end - start <= PART_PAGE_MAX)
    }

    print(f"\n{pdf.name}: {len(reader.pages)} trang, {len(chapters)} mục theo bookmark\n")
    for n, (title, start, end) in enumerate(chapters, 1):
        print(f"  {'✓' if n in keep else '·'} {n:3d}  {title}  (tr. {start + 1}–{end})")
    print()
    while True:
        spec = ask("Chương cần lấy", ranges(keep))
        try:
            chosen = p2s.parse_selection(spec, len(chapters))
            break
        except (SystemExit, ValueError) as error:
            print(f"  {error}")
    too_long = [n for n in chosen if chapters[n - 1][2] - chapters[n - 1][1] > p2s.MAX_PAGES]
    if too_long:
        raise SystemExit(f"Chapters {too_long} exceed MinerU's {p2s.MAX_PAGES}-page limit; use scripts/pdf_to_source.py --level 2.")

    title_guess, subtitle = guess_title(reader, pdf)
    title = ask("Tên sách", title_guess)
    while True:
        slug = ask("Slug (đường dẫn)", p2s.slugify(title))
        if not SLUG_RE.match(slug):
            print("  chỉ dùng chữ thường không dấu, số và dấu gạch")
            continue
        if (BOOKS / slug).exists() and not confirm(f"  Sách '{slug}' đã có. Thay thế (giữ khối book: cũ)?"):
            continue
        break
    author = ask("Tác giả", (reader.metadata.author or "").strip() if reader.metadata else "")
    year = ask("Năm", guess_year(reader))
    lang = ask("Ngôn ngữ (vi/en)", guess_lang(reader, [chapters[n - 1] for n in sorted(chosen)]))
    if lang not in MINERU_LANGUAGE:
        raise SystemExit("Language must be vi or en.")

    pages = sum(chapters[n - 1][2] - chapters[n - 1][1] for n in chosen)
    if not confirm(f"\nChuyển {len(chosen)} chương ({pages} trang) bằng MinerU?"):
        return
    source, cache = WORK / slug, WORK / f"{slug}.mineru"
    mineru = p2s.MinerU(
        os.environ.get("MINERU_API_BASE", "https://mineru.net/api/v4"),
        os.environ.get("MINERU_API_TOKEN", ""),  # only needed for chapters not in the cache
        os.environ.get("MINERU_MODEL", "vlm"),
        MINERU_LANGUAGE[lang],
        False,
        300,
    )
    p2s.convert(reader, chapters, chosen, source, cache, mineru, poll_interval=10, timeout=3600)

    print(f"\nĐã chuyển xong. Xem lại kết quả ở: {source}")
    if not confirm("Import vào thư viện?"):
        print(f'Import sau bằng: python import_book.py "{source}" {slug} "{title}" --keep-dollars')
        return
    command = [sys.executable, "-X", "utf8", str(ROOT / "import_book.py"), str(source), slug, title, "--keep-dollars"]
    if (BOOKS / slug).exists():
        command.append("--force")
    if subprocess.run(command, cwd=ROOT).returncode != 0:
        raise SystemExit("import_book.py failed (see above); nothing else was changed.")

    book_dir = BOOKS / slug
    cover = save_cover(reader, book_dir)
    write_book_block(
        book_dir / "index.md",
        {
            "author": json.dumps(author, ensure_ascii=False) if author else "",
            "year": year,
            "description": json.dumps(subtitle, ensure_ascii=False) if subtitle else "",
            "cover": f"./{cover}" if cover else "",
            "order": next_shelf_order(),
        },
    )
    print(f"\nXong: src/content/docs/books/{slug}/  — chạy `npm run dev` để xem.")


if __name__ == "__main__":
    main()
