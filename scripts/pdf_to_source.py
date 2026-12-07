"""Turn a PDF book into a source folder for import_book.py, using the MinerU cloud API.

The PDF is cut into chapters at its bookmarks (outline). Each chapter goes to MinerU as its own
PDF, which also keeps every request under MinerU's 200-page limit. Each result becomes one chapter
file:

  <out>/01-<chapter>.md     "# <bookmark title>" + MinerU's Markdown, its headings one level down
  <out>/figures/01/...      that chapter's images (MinerU names restart at page 0 in every chapter)

Then review <out> and run import_book.py as usual.

MinerU results are cached by chapter content (default <out>.mineru/), so a re-run only sends
chapters that are new or failed: the API's daily quota counts pages.

Usage:
  python scripts/pdf_to_source.py book.pdf out/ --dry-run            # list chapters, send nothing
  python scripts/pdf_to_source.py book.pdf out/ --chapters 3-24      # convert chapters 3..24
  python scripts/pdf_to_source.py book.pdf out/ --level 2            # every chapter is nested under a part
  python scripts/pdf_to_source.py book.pdf out/ --split '^Part'      # only the "Part …" bookmarks hold chapters

Settings come from the environment or from the repository's .env (git-ignored; see .env.example):
MINERU_API_TOKEN (required, created on https://mineru.net/apiManage), MINERU_MODEL, MINERU_API_BASE.
Variables already set in the environment win over .env. Python packages: pypdf, requests
(scripts/requirements.txt).
"""

import argparse
import hashlib
import io
import logging
import os
import re
import shutil
import sys
import time
import unicodedata
import zipfile
from pathlib import Path

import requests
from pypdf import PdfReader, PdfWriter

log = logging.getLogger("pdf_to_source")

ENV_FILE = Path(__file__).resolve().parent.parent / ".env"

# MinerU precise API limits (https://mineru.net/apiManage/docs).
MAX_PAGES = 200
MAX_BYTES = 200 * 1024 * 1024
URLS_PER_REQUEST = 50
DONE, FAILED = "done", "failed"

FENCE_RE = re.compile(r"^ {0,3}(`{3,}|~{3,})")
HEADING_RE = re.compile(r"^(#{1,5}) ")
IMAGE_REF_RE = re.compile(r"(\]\(\s*<?|\bsrc=[\"'])(?:\./)?images/")


# ------------------------------------------------------------------ chapters ----

def outline_chapters(reader, level, split=None):
    """[(title, first_page, end_page)] from bookmarks at depth <= level, in page order. Bookmarks whose
    title matches `split` (e.g. parts) also contribute their children, one level further down."""
    marks = []

    def walk(items, depth):
        title = None  # of the bookmark that a following child list belongs to
        for item in items:
            if isinstance(item, list):
                if depth < level or (split and title and split.search(title)):
                    walk(item, depth + 1)
                continue
            title = " ".join(item.title.split())
            page = reader.get_destination_page_number(item)
            if page is not None and page >= 0:
                marks.append((title, page))

    walk(reader.outline, 1)
    # PDFs split at page boundaries: of several bookmarks starting on one page, the first (a chapter,
    # before its first section) names the chapter and the others fall inside it.
    starts = {}
    for title, page in marks:
        if page in starts:
            log.warning("bookmark %r starts on page %d with %r; it stays inside that chapter", title, page + 1, starts[page])
        else:
            starts[page] = title
    pages = sorted(starts)
    return [(starts[p], p, pages[i + 1] if i + 1 < len(pages) else len(reader.pages)) for i, p in enumerate(pages)]


def parse_selection(spec, count):
    """'1,3-5' -> {1, 3, 4, 5} (1-based chapter numbers)."""
    chosen = set()
    for part in spec.split(","):
        first, _, last = part.strip().partition("-")
        lo, hi = int(first), int(last or first)
        if not 1 <= lo <= hi <= count:
            raise SystemExit(f"[pdf_to_source] --chapters {spec!r}: chapters are numbered 1..{count}")
        chosen.update(range(lo, hi + 1))
    return chosen


def slugify(title):
    text = unicodedata.normalize("NFKD", title.replace("đ", "d").replace("Đ", "D"))
    text = text.encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")[:60] or "chapter"


def chapter_pdf(reader, start, end):
    writer = PdfWriter()
    for page in reader.pages[start:end]:
        writer.add_page(page)
    buffer = io.BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


# ------------------------------------------------------------------- MinerU ----

class MinerU:
    def __init__(self, base_url, token, model, language, ocr, http_timeout):
        self.base_url = base_url.rstrip("/")
        self.headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        self.options = {"model_version": model, "language": language, "enable_formula": True, "enable_table": True}
        self.ocr = ocr
        self.http_timeout = http_timeout

    def _call(self, method, path, **kwargs):
        start = time.monotonic()
        response = requests.request(method, f"{self.base_url}{path}", headers=self.headers, timeout=self.http_timeout, **kwargs)
        log.info("%s %s -> HTTP %d in %.2fs", method, path, response.status_code, time.monotonic() - start)
        response.raise_for_status()
        body = response.json()
        if body.get("code") != 0:
            raise RuntimeError(f"MinerU {path}: code {body.get('code')} {body.get('msg')} (trace_id {body.get('trace_id')})")
        return body["data"]

    def submit(self, files):
        """files: [(name, pdf_bytes)] -> batch_id. Upload URLs are signed: PUT the bytes, no headers."""
        if self.headers["Authorization"] == "Bearer ":
            raise SystemExit(f"[pdf_to_source] MINERU_API_TOKEN is not set (add it to {ENV_FILE})")
        data = self._call(
            "POST",
            "/file-urls/batch",
            json={**self.options, "files": [{"name": name, "is_ocr": self.ocr, "data_id": name} for name, _ in files]},
        )
        for (name, pdf), url in zip(files, data["file_urls"]):
            start = time.monotonic()
            response = requests.put(url, data=pdf, timeout=self.http_timeout)
            log.info("upload %s (%.1f MB) -> HTTP %d in %.2fs", name, len(pdf) / 1e6, response.status_code, time.monotonic() - start)
            response.raise_for_status()
        return data["batch_id"]

    def wait(self, batch_id, names, poll_interval, timeout):
        """Poll until every file is done or failed -> {name: result item}."""
        deadline = time.monotonic() + timeout
        while True:
            items = {item["file_name"]: item for item in self._call("GET", f"/extract-results/batch/{batch_id}")["extract_result"]}
            finished = {n: items[n] for n in names if items.get(n, {}).get("state") in (DONE, FAILED)}
            progress = ", ".join(f"{n}:{items.get(n, {}).get('state', '?')}" for n in names if n not in finished)
            if len(finished) == len(names):
                return finished
            if time.monotonic() > deadline:
                raise TimeoutError(f"MinerU batch {batch_id} not finished after {timeout}s ({progress})")
            log.info("batch %s: %d/%d finished; waiting on %s", batch_id, len(finished), len(names), progress)
            time.sleep(poll_interval)

    def download(self, url):
        start = time.monotonic()
        response = requests.get(url, timeout=self.http_timeout)
        log.info("download result zip (%.1f MB) -> HTTP %d in %.2fs", len(response.content) / 1e6, response.status_code, time.monotonic() - start)
        response.raise_for_status()
        return response.content


# ------------------------------------------------------------ result -> page ----

def shift_headings(markdown):
    """Every Markdown heading one level down (outside code fences): the chapter title is the H1."""
    lines, fence = [], None
    for line in markdown.split("\n"):
        m = FENCE_RE.match(line)
        if m and (fence is None or m.group(1).startswith(fence)):
            fence = None if fence else m.group(1)[:3]
        elif fence is None and HEADING_RE.match(line):
            line = "#" + line
        lines.append(line)
    return "\n".join(lines)


def fold(text):
    return re.sub(r"\W+", " ", unicodedata.normalize("NFKC", text)).strip().casefold()


def chapter_page(title, label, archive, out_dir):
    """Write the chapter's images to out_dir/figures/<label>/ and return its Markdown page."""
    names = archive.namelist()
    md_name = "full.md" if "full.md" in names else next((n for n in names if n.endswith(".md")), None)
    if md_name is None:
        raise RuntimeError(f"chapter {label}: no Markdown in the MinerU result ({len(names)} files)")
    prefix = md_name.rpartition("/")[0]
    images_dir = f"{prefix}/images/" if prefix else "images/"
    figures = f"figures/{label}"
    for name in names:
        if name.startswith(images_dir) and not name.endswith("/"):
            target = out_dir / figures / name[len(images_dir):]
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(archive.read(name))

    body = archive.read(md_name).decode("utf-8-sig").replace("\r\n", "\n")
    body = IMAGE_REF_RE.sub(lambda m: f"{m.group(1)}./{figures}/", body)
    body = shift_headings(body).strip("\n")
    # The chapter usually starts with its own heading: keep one copy, the bookmark title.
    first, _, rest = body.partition("\n")
    if first.startswith("## ") and fold(first[3:]) == fold(title):
        body = rest.lstrip("\n")
    return f"# {title}\n\n{body}\n"


def convert(reader, chapters, chosen, out_dir, cache, mineru, poll_interval, timeout):
    """Send the chosen chapters (1-based numbers) to MinerU, or take them from `cache`, and write the
    source folder `out_dir` (replaced if it exists)."""
    cache.mkdir(parents=True, exist_ok=True)
    # Chapter PDFs, named by number; results cached under the hash of the chapter PDF and the options.
    jobs = {}
    for n in sorted(chosen):
        title, start, end = chapters[n - 1]
        pdf = chapter_pdf(reader, start, end)
        if len(pdf) > MAX_BYTES:
            raise SystemExit(f"[pdf_to_source] chapter {n} is {len(pdf) / 1e6:.0f} MB, over MinerU's 200 MB limit")
        key = hashlib.sha256(pdf + repr((mineru.options["model_version"], mineru.options["language"], mineru.ocr)).encode()).hexdigest()[:24]
        jobs[n] = {"title": title, "name": f"{n:03d}.pdf", "pdf": pdf, "zip": cache / f"{key}.zip"}

    pending = [n for n in jobs if not jobs[n]["zip"].exists()]
    print(f"{len(jobs)} chapters: {len(jobs) - len(pending)} cached, {len(pending)} to send to MinerU")
    failed = {}
    for i in range(0, len(pending), URLS_PER_REQUEST):
        batch = [jobs[n] for n in pending[i : i + URLS_PER_REQUEST]]
        batch_id = mineru.submit([(job["name"], job["pdf"]) for job in batch])
        results = mineru.wait(batch_id, [job["name"] for job in batch], poll_interval, timeout)
        for job in batch:
            result = results[job["name"]]
            if result["state"] == DONE:
                job["zip"].write_bytes(mineru.download(result["full_zip_url"]))
            else:
                failed[job["name"]] = result.get("err_msg") or "no error message"
    if failed:
        for name, error in failed.items():
            log.error("chapter %s failed: %s", name, error)
        raise SystemExit(f"[pdf_to_source] {len(failed)} chapter(s) failed; finished ones are cached, re-run to retry")

    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True)
    width = max(2, len(str(len(chapters))))  # file names sort in chapter order
    for n, job in jobs.items():
        label = f"{n:0{width}d}"
        with zipfile.ZipFile(job["zip"]) as archive:
            page = chapter_page(job["title"], label, archive, out_dir)
        (out_dir / f"{label}-{slugify(job['title'])}.md").write_text(page, encoding="utf-8", newline="\n")


# --------------------------------------------------------------------- main ----

def load_env_file(path):
    """KEY=VALUE lines (optional `export `, quotes, # comments) into os.environ, without overriding."""
    if not path.is_file():
        return
    for number, line in enumerate(path.read_text(encoding="utf-8-sig").splitlines(), 1):
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        key, sep, value = line.removeprefix("export ").partition("=")
        if not sep:
            raise SystemExit(f"[pdf_to_source] {path.name}:{number}: expected KEY=VALUE")
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "'\"":
            value = value[1:-1]
        os.environ.setdefault(key.strip(), value)


def main():
    load_env_file(ENV_FILE)
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("pdf", type=Path)
    parser.add_argument("out_dir", type=Path, help="source folder to create (must not exist unless --force)")
    parser.add_argument("--dry-run", action="store_true", help="list the chapters and stop")
    parser.add_argument("--chapters", help="chapter numbers to convert, e.g. 3-24 or 1,3-5 (default: all)")
    parser.add_argument("--level", type=int, default=1, help="deepest bookmark level that starts a chapter (default 1)")
    parser.add_argument("--split", type=re.compile, help="regex: bookmarks it matches (e.g. '^Part') are split into their children")
    parser.add_argument("--force", action="store_true", help="replace an existing out_dir")
    parser.add_argument("--language", default="en", help="MinerU OCR language, e.g. en, latin, ch (default en)")
    parser.add_argument("--ocr", action="store_true", help="force OCR (scanned books)")
    parser.add_argument("--model", default=os.environ.get("MINERU_MODEL", "vlm"), help="MinerU model_version (default vlm)")
    parser.add_argument("--api-base", default=os.environ.get("MINERU_API_BASE", "https://mineru.net/api/v4"))
    parser.add_argument("--cache-dir", type=Path, help="where MinerU results are kept (default <out_dir>.mineru)")
    parser.add_argument("--poll-interval", type=float, default=10, help="seconds between status checks")
    parser.add_argument("--timeout", type=float, default=3600, help="seconds to wait for a batch")
    parser.add_argument("--http-timeout", type=float, default=300, help="seconds per HTTP request")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

    reader = PdfReader(args.pdf)
    chapters = outline_chapters(reader, args.level, args.split)
    if not chapters:
        raise SystemExit(f"[pdf_to_source] {args.pdf.name} has no bookmarks at level <= {args.level}; cannot find chapters")
    chosen = parse_selection(args.chapters, len(chapters)) if args.chapters else set(range(1, len(chapters) + 1))

    print(f"{args.pdf.name}: {len(reader.pages)} pages, {len(chapters)} chapters (pages before the first bookmark are skipped)")
    for n, (title, start, end) in enumerate(chapters, 1):
        print(f"  {'*' if n in chosen else ' '} {n:3d}  p.{start + 1}-{end} ({end - start})  {title}")
    too_long = [n for n, (_, start, end) in enumerate(chapters, 1) if n in chosen and end - start > MAX_PAGES]
    if too_long:
        raise SystemExit(f"[pdf_to_source] chapters {too_long} exceed MinerU's {MAX_PAGES}-page limit; try --level 2 or --split")
    if args.dry_run:
        return

    token = os.environ.get("MINERU_API_TOKEN", "")  # only needed for chapters not in the cache
    if args.out_dir.exists() and not args.force:
        raise SystemExit(f"[pdf_to_source] {args.out_dir} exists; use --force to replace it")
    cache = args.cache_dir or args.out_dir.with_name(args.out_dir.name + ".mineru")
    mineru = MinerU(args.api_base, token, args.model, args.language, args.ocr, args.http_timeout)
    convert(reader, chapters, chosen, args.out_dir, cache, mineru, args.poll_interval, args.timeout)
    print(f"wrote {len(chosen)} chapters to {args.out_dir}. Review them, then:")
    print(f'  python import_book.py {args.out_dir} <slug> "<Book title>" --keep-dollars --dry-run')


if __name__ == "__main__":
    sys.exit(main())
