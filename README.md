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

## Thêm sách từ PDF (cách nhanh)

Cài đặt một lần:

```bash
python -m venv .venv && .venv/Scripts/pip install -r scripts/requirements.txt   # Linux/macOS: .venv/bin/pip
cp .env.example .env        # điền MINERU_API_TOKEN (tạo ở https://mineru.net/apiManage)
```

Mỗi cuốn sách chỉ cần một lệnh:

```bash
./add-book "sách.pdf"
```

Tool tự đoán mọi thứ rồi hỏi lại. Bấm **Enter** để nhận giá trị trong ngoặc, hoặc gõ giá trị khác.

1. **Chương:** lấy từ bookmark của PDF. Các bookmark "Part …" được tách thành chương; bìa, mục lục,
   chỉ mục và trang bìa của từng Part được bỏ.
2. **Thông tin sách:** tên sách, slug, tác giả, năm và ngôn ngữ, lấy từ metadata của PDF, tên file và trang copyright.
3. **Chuyển đổi:** các chương được chuyển bằng [MinerU](https://mineru.net/apiManage/docs), rồi tool
   dừng lại để bạn xem kết quả trong `~/.cache/knowledge-base/<slug>/`.
4. **Import:** sách được đưa vào `src/content/docs/books/<slug>/` (chương trong `en/`, xem mục
   "Import" bên dưới), kèm khối `book:` đã điền sẵn (bìa lấy từ trang 1 của PDF, mô tả lấy từ phụ đề,
   vị trí cuối tủ sách). Ngôn ngữ chỉ dùng cho OCR của MinerU; import không dịch.

Sau đó chạy `npm run dev` để xem.

- **Gửi sách lên dịch vụ ngoài:** nội dung sách được upload lên máy chủ của MinerU.
- **Kiểm tra lại:** kết quả là văn bản do máy chuyển đổi, nên xem lại bảng, công thức và chú thích.
- **Cache:** kết quả MinerU được giữ lại, nên chạy lại cùng cuốn sách không tốn thêm hạn mức.
  Mỗi tài khoản có 1000 trang mỗi ngày ở mức ưu tiên cao.
- **PDF không có bookmark, hoặc cần chia chương khác:** dùng
  `scripts/pdf_to_source.py` (mục "Từ PDF, từng bước" bên dưới).

## Thêm một cuốn sách (từ Markdown)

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

#### Từ PDF, từng bước (MinerU)

`scripts/pdf_to_source.py` cắt PDF theo bookmark (mục lục nhúng trong PDF), gửi mỗi chương lên
[MinerU](https://mineru.net/apiManage/docs) để chuyển sang Markdown, rồi tạo sẵn thư mục nguồn ở
trên. Ảnh của từng chương nằm trong `figures/NN/`, tiêu đề chương lấy từ bookmark, các heading của
MinerU được hạ một cấp.

```bash
pip install -r scripts/requirements.txt          # pypdf, requests, pillow
cp .env.example .env                              # rồi điền MINERU_API_TOKEN (tạo ở https://mineru.net/apiManage)
python scripts/pdf_to_source.py book.pdf my-book --dry-run        # xem danh sách chương, không gửi gì
python scripts/pdf_to_source.py book.pdf my-book --chapters 2-14  # bỏ bìa, mục lục, phụ lục...
```

- **Gửi sách lên dịch vụ ngoài:** nội dung sách được upload lên máy chủ của MinerU.
- **Sách chia theo phần:** nếu chương nằm trong bookmark "Part …", dùng `--split '^Part'`. Chỉ những
  bookmark khớp mẫu mới được tách thành bookmark con; trang bìa của mỗi Part thành một mục riêng, bỏ đi
  bằng `--chapters`. Nếu mọi chương đều nằm ở bookmark cấp 2 thì dùng `--level 2`.
- **Giới hạn:** mỗi chương tối đa 200 trang và 200 MB. Mỗi tài khoản có 1000 trang mỗi ngày ở mức ưu tiên cao.
- **Cache:** kết quả MinerU lưu trong `my-book.mineru/` (đã có trong `.gitignore`). Chạy lại chỉ gửi những chương mới hoặc bị lỗi.
- **Tùy chọn khác:** `--language` (mặc định `en`), `--ocr` cho sách scan, `--model` (mặc định `vlm`).
- **PDF không có bookmark:** tool dừng và báo lỗi.

Kết quả là văn bản do máy chuyển đổi. Hãy xem lại thư mục `my-book/` (bảng, công thức, chú thích)
trước khi chạy `import_book.py`. Khi import thư mục do MinerU tạo, thêm `--keep-dollars`: MinerU đã
tự escape ký hiệu tiền tệ `$`, và công thức của nó (`$6 4 ,$`) sẽ bị nhầm thành tiền tệ nếu không có cờ này.

### 2. Import

```bash
python import_book.py <thư-mục-nguồn> <slug> "<Tên sách>" --dry-run   # xem trước mọi thay đổi
python import_book.py <thư-mục-nguồn> <slug> "<Tên sách>"             # ghi vào src/content/docs/books/<slug>/
python import_book.py <thư-mục-nguồn> <slug> "<Tên sách>" --force     # import lại một sách đã có (giữ vi/)
```

Mỗi Book có bản gốc (`en/`) và bản dịch (`vi/`) là hai thư mục ngang hàng, dùng chung trang giới
thiệu và ảnh (xem `docs/adr/0001-bilingual-book-layout.md`). Import chỉ tạo bản gốc, **không dịch**:

```
src/content/docs/books/<slug>/
├── index.md          # trang giới thiệu Book (khối book:)
├── en/               # các chương bản gốc, do import ghi
│   ├── 01-preface.md
│   └── 02-chapter-one.md
├── vi/               # bản dịch (nếu có), import không ghi và --force không xoá
├── figures/          # ảnh dùng chung cho en/ và vi/
└── cover.jpg
```

`slug` là tên trên URL, chỉ gồm chữ thường, số và dấu gạch, ví dụ `clean-architecture`.

Script **không viết lại nội dung sách**. Chỉ có bốn phép biến đổi:

1. H1 đầu file chuyển thành `title` trong frontmatter.
2. `$` đứng trước chữ số (tiền tệ) chuyển thành `\$`, để không bị hiểu nhầm là công thức toán.
3. Link sang chương khác dạng `ch01.md` chuyển thành `../ch01/`.
4. Trong chương (nằm dưới `en/`, thấp hơn thư mục ảnh một cấp): link ảnh `./figures/x.png` chuyển
   thành `../figures/x.png`, ảnh HTML `<img src="./x">` thành `../../x` (bản sao trong `public/books/<slug>/`).

Trước khi ghi, script đảo ngược bốn phép này và so với file gốc. Lệch bất kỳ byte nào thì dừng
với lỗi. Ảnh bị thiếu cũng làm script dừng trước khi ghi, kể cả khi chạy `--dry-run`.

### 3. Điền thông tin sách

Thêm khối `book:` vào frontmatter của `src/content/docs/books/<slug>/index.md`. Khi chạy
`--force`, khối này được giữ nguyên.

```yaml
book:
  author: "Robert C. Martin"
  year: 2017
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
├── content/docs/books/<slug>/   # nội dung sách (index.md, en/ và vi/ chứa các chương, ảnh dùng chung)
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
add-book                         # thêm sách từ PDF trong một lệnh (scripts/add_book.py)
```
