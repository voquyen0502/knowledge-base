# 03: Chuyển nốt các Book còn lại và bỏ hỗ trợ bố cục cũ

**What to build:** Mọi Book đều ở bố cục mới: AI Engineering và A Philosophy of Software Design trong `en/`, AI Agents in Depth và The Mom Test trong `vi/`. Ngôn ngữ của Book không còn khai báo tay (`book.lang` bị bỏ) mà suy ra từ các phiên bản có mặt; tủ sách hiện nhãn ngôn ngữ theo dữ liệu suy ra. Phần đọc bố cục cũ trong mô hình Book bị xoá (bước contract). Mọi URL cũ chuyển hướng đúng. Xem spec `.scratch/bilingual-site/spec.md`.

**Blocked by:** 02 (Tracer bullet: Release It! chuyển sang bố cục `en/`).

**Status:** ready-for-agent

- [ ] Chạy script chuyển dữ liệu cho bốn Book còn lại, `--dry-run` được duyệt trước, kiểm tra đảo ngược pass cho mọi Chapter
- [ ] `book.lang` bị bỏ khỏi frontmatter và schema; ngôn ngữ Book suy ra từ phiên bản có mặt, có test (chỉ `en`, chỉ `vi`, cả hai)
- [ ] Mô hình Book không còn đọc bố cục cũ; test bố cục cũ bị xoá
- [ ] Vùng nội dung Chapter mang `lang` theo phiên bản (`en`/`vi`), phần UI chèn vào vẫn `lang="vi"`
- [ ] Mọi Chapter cũ của năm Book có trang chuyển hướng tới đích tồn tại (script kiểm tra sau build pass)
- [ ] `npm run build:secure` thành công
