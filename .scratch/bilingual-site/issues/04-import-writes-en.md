# 04: Import ghi vào `en/`

**What to build:** Import một Source folder (trực tiếp bằng `import_book.py` hoặc qua `./add-book`) tạo Book ở bố cục mới: Chapter trong `en/`, ảnh trong thư mục ảnh dùng chung, link ảnh trỏ lên một cấp. Import không dịch. README mô tả bố cục mới và cách import. Xem spec `.scratch/bilingual-site/spec.md` (Import).

**Blocked by:** 02 (Tracer bullet: Release It! chuyển sang bố cục `en/`).

**Status:** ready-for-agent

- [ ] `import_book.py` ghi Chapter vào `en/` và ảnh vào thư mục dùng chung; trang giới thiệu Book ở cấp Book
- [ ] Kiểm tra round-trip của `import_book.py` pass với vị trí mới (bao gồm phép viết lại link ảnh)
- [ ] `./add-book` dùng bố cục mới, không còn ghi `book.lang`
- [ ] Import lại một Book hiện có ở chế độ `--dry-run` cho ra đúng bố cục mà ticket 02/03 tạo
- [ ] README mô tả bố cục `en/`/`vi/` và việc import không dịch
