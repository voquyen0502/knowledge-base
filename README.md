# Thư viện cá nhân

Tủ sách kỹ thuật đọc trên web, ưu tiên điện thoại, được mã hóa bằng mật khẩu. Xây bằng
[Astro Starlight](https://starlight.astro.build), mã hóa bằng [StatiCrypt](https://github.com/robinmoisson/staticrypt),
deploy lên GitHub Pages.

- **Tủ sách**: bìa, tác giả, năm, ngôn ngữ, chủ đề, thời gian đọc ước tính; mục "Đang đọc dở".
- **Đọc**: tiến độ và vị trí đọc lưu trên từng thiết bị, đọc tiếp đúng chỗ, dấu ✓ chương đã đọc.
- **Tùy chỉnh hiển thị**: cỡ chữ, giãn dòng, độ rộng cột, chữ có chân / không chân, giao diện Sáng / Sepia / Tối.
- **Trên điện thoại**: thanh "trong trang này" tự ẩn khi cuộn, vuốt ngang để chuyển chương, chú thích mở tại chỗ, chạm để phóng ảnh.
- **Tìm kiếm toàn văn**: xem trước kết quả ngay trong ô tìm kiếm; chỉ mục được mã hóa như các trang sách.
- **Đọc offline**: nút "Lưu để đọc offline" trên trang sách (service worker, cài được như app).
- **In / Lưu PDF**: cả cuốn trên một trang, dàn trang kiểu sách in (ElegantBook).
- Công thức toán (KaTeX) được render sẵn lúc build, không cần JavaScript.

## Cài đặt

Yêu cầu: Node 22.23.4 trở lên (theo yêu cầu của Astro 7), Python 3 (chỉ để import sách, không cần thư viện ngoài).

```bash
npm ci
npm run dev        # http://localhost:4321/knowledge-base/ (không mã hóa)
```

## Thêm một cuốn sách

### 1. Chuẩn bị thư mục nguồn

Mỗi chương là một file Markdown, tất cả nằm trong cùng một thư mục:

```
my-book/
├── index.md          # tùy chọn: lời giới thiệu; nếu không có, script tạo trang trống
├── 01-preface.md
├── 02-chapter-one.md
├── figures/          # ảnh
└── cover.jpg         # tùy chọn: ảnh bìa
```

- Thứ tự chương lấy theo **tên file** (`index.md` luôn đứng đầu), nên hãy đặt tiền tố `01-`, `02-`…
- Tên chương lấy từ dòng `# H1` đầu tiên của file; file không có H1 thì dùng tên file.
- Ảnh phải trỏ tới file nằm trong thư mục nguồn, ví dụ `![](./figures/x.png)`.
- Mọi file và thư mục không phải `.md` được chép nguyên.

Sách ở dạng EPUB cần chuyển sang Markdown trước (ví dụ bằng pandoc), rồi tách mỗi chương một file.
Sách PDF có thể dùng `scripts/pdf_to_source.py` bên dưới.

#### Từ PDF (MinerU)

`scripts/pdf_to_source.py` cắt PDF theo bookmark (mục lục nhúng trong PDF), gửi mỗi chương lên
[MinerU](https://mineru.net/apiManage/docs) để chuyển sang Markdown, rồi tạo sẵn thư mục nguồn ở
trên. Ảnh của từng chương nằm trong `figures/NN/`, tiêu đề chương lấy từ bookmark, các heading của
MinerU được hạ một cấp.

```bash
pip install -r scripts/requirements.txt          # pypdf, requests
export MINERU_API_TOKEN='...'                     # tạo ở https://mineru.net/apiManage
python scripts/pdf_to_source.py book.pdf my-book --dry-run        # xem danh sách chương, không gửi gì
python scripts/pdf_to_source.py book.pdf my-book --chapters 2-14  # bỏ bìa, mục lục, phụ lục...
```

- **Gửi sách lên dịch vụ ngoài:** nội dung sách được upload lên máy chủ của MinerU.
- **Sách chia theo phần:** nếu Part I, Part II… nằm ở bookmark cấp 1 và các chương ở cấp 2, thêm `--level 2`.
- **Giới hạn:** mỗi chương tối đa 200 trang và 200 MB. Mỗi tài khoản có 1000 trang mỗi ngày ở mức ưu tiên cao.
- **Cache:** kết quả MinerU lưu trong `my-book.mineru/` (đã có trong `.gitignore`). Chạy lại chỉ gửi những chương mới hoặc bị lỗi.
- **Tùy chọn khác:** `--language` (mặc định `en`), `--ocr` cho sách scan, `--model` (mặc định `vlm`).
- **PDF không có bookmark:** tool dừng và báo lỗi.

Kết quả là văn bản do máy chuyển đổi. Hãy xem lại thư mục `my-book/` (bảng, công thức, chú thích)
trước khi chạy `import_book.py`.

### 2. Import

```bash
python import_book.py <thư-mục-nguồn> <slug> "<Tên sách>" --dry-run   # xem trước mọi thay đổi
python import_book.py <thư-mục-nguồn> <slug> "<Tên sách>"             # ghi vào src/content/docs/books/<slug>/
python import_book.py <thư-mục-nguồn> <slug> "<Tên sách>" --force     # import lại một sách đã có
```

`slug` là tên trên URL, chỉ gồm chữ thường, số và dấu gạch, ví dụ `clean-architecture`.

Script **không viết lại nội dung sách**. Chỉ có ba phép biến đổi:

1. H1 đầu file chuyển thành `title` trong frontmatter.
2. `$` đứng trước chữ số (tiền tệ) chuyển thành `\$`, để không bị hiểu nhầm là công thức toán.
3. Link sang chương khác dạng `ch01.md` chuyển thành `../ch01/`.

Sau khi ghi, script đảo ngược ba phép này và so với file gốc. Lệch bất kỳ byte nào thì dừng
với lỗi. Ảnh bị thiếu cũng làm script dừng trước khi ghi, kể cả khi chạy `--dry-run`.

### 3. Điền thông tin sách

Thêm khối `book:` vào frontmatter của `src/content/docs/books/<slug>/index.md`. Khi chạy
`--force`, khối này được giữ nguyên.

```yaml
book:
  author: "Robert C. Martin"
  year: 2017
  lang: en                  # vi | en: thời gian đọc ước tính, ngắt chữ
  cover: ./cover.jpg        # không có thì tự tạo bìa chữ
  description: "Một câu giới thiệu hiện trên tủ sách"
  topics: ["Architecture", "Design"]
  order: 5                  # vị trí trên tủ sách
```

Các trường được kiểm tra theo schema trong `src/content.config.ts`. Sách tự xuất hiện trên thanh
bên, tủ sách, tìm kiếm, bản offline và trang in, không cần sửa cấu hình.

## Build và deploy

```bash
export STATICRYPT_PASSWORD='...'
npm run build:secure
npm run preview
```

`build:secure` chạy lần lượt các bước sau:

| Bước | Lệnh | Việc làm |
|---|---|---|
| 1 | `astro build` | Build site vào `dist/` |
| 2 | `scripts/offline-assets.mjs` | Ghi danh sách tệp của từng sách cho nút "Lưu để đọc offline" |
| 3 | `scripts/encrypt.mjs` | Mã hóa `dist/books/`, `dist/search/`, `404.html` và `search-index.json` |
| 4 | `scripts/verify-encryption.mjs` | Báo lỗi nếu còn trang chưa mã hóa hoặc tìm thấy câu trong sách ở dạng chưa mã hóa |

Chạy từ WSL với Node của Windows thì cần `export WSLENV=STATICRYPT_PASSWORD` để biến môi trường được chuyển sang.

**Deploy**: push lên `main`, GitHub Actions (`.github/workflows/deploy.yml`) sẽ chạy `build:secure`
rồi đăng lên GitHub Pages. Cần cấu hình hai thứ:

- Secret `WIKI_PASSWORD`, chính là mật khẩu đọc sách.
- Settings → Pages → Source = **GitHub Actions**.

`sync.sh` commit `src/content/docs/`, `public/` và `astro.config.mjs` rồi **push thẳng lên `main`**.
Chỉ dùng script này khi đang ở nhánh `main`.

## Bảo mật

- **Phạm vi mã hóa**: trang chủ để công khai. Mọi trang sách, trang tìm kiếm, trang 404 và chỉ
  mục tìm kiếm đều được mã hóa AES bằng mật khẩu.
- **Mật khẩu**: chỉ lấy từ biến môi trường, không có trong code. Salt cố định trong
  `.staticrypt.json` để "Ghi nhớ trên thiết bị này" vẫn còn hiệu lực qua các lần deploy. Đổi salt
  thì mọi người phải nhập lại mật khẩu.
- **Khóa lại**: nút 🔒 trên header xóa mật khẩu đã ghi nhớ trên thiết bị.
- **Chặn lộ nội dung**: Pagefind và sitemap đều tắt, vì cả hai sinh tệp không mã hóa được. Mọi
  trang đều có `robots: noindex, nofollow`.

**Giới hạn đã biết**:

- Ảnh (`dist/_astro/`) không được mã hóa. Ai biết đúng đường dẫn vẫn xem được ảnh, nhưng chữ thì không.
- Trang chủ, tên miền và cấu trúc thư mục `books/<slug>/` là công khai.
- Tiến độ đọc và cài đặt hiển thị chỉ lưu trong `localStorage` của từng thiết bị.

## Cấu trúc thư mục

```
src/
├── content/docs/books/<slug>/   # nội dung sách (index.md + các chương)
├── content.config.ts            # schema frontmatter `book:`
├── components/                  # các component thay thế của Starlight: Head, Sidebar, Search,
│                                #   MarkdownContent (tủ sách, trang sách, tiến độ), ReaderSettings,
│                                #   MobileTableOfContents, FootnotePopover, ImageZoom, OfflineButton…
├── lib/                         # books.ts, reading-progress.ts, search-engine.ts…
├── pages/                       # search, search-index.json, books/[slug]/print
├── styles/book.css              # typography, màu theo giao diện, bản in
└── assets/fonts/                # TeX Gyre Termes X (bản in)
public/                          # sw.js, manifest, icons, swipe-nav.js
scripts/                         # offline-assets, encrypt, verify-encryption, pdf_to_source (PDF → thư mục nguồn)
import_book.py                   # import sách từ thư mục Markdown
```
