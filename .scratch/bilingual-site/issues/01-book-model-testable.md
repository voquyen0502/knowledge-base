# 01: Tách phần logic của mô hình Book để test được

**What to build:** Prefactor. Mô hình Book (danh sách Book, Chapter theo thứ tự, thời gian đọc) được tách thành phần logic thuần (nhận danh sách entry, trả về Book) và phần mỏng đọc content collection của Astro. Phần logic thuần có test bằng `node:test` có sẵn của Node, không thêm thư viện. Người đọc không thấy gì thay đổi. Xem spec `.scratch/bilingual-site/spec.md` (Implementation Decisions: Mô hình Book; Testing Decisions).

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Phần logic thuần không import `astro:content`, nhận entry (id, title, sidebar order, body, frontmatter `book`) và trả về danh sách Book như hiện nay
- [ ] Có lệnh `npm test` chạy test `node:test` cho phần logic thuần
- [ ] Test bao phủ: thứ tự Book theo `book.order` rồi tiêu đề; thứ tự Chapter theo `sidebar.order` rồi id; thời gian đọc theo ngôn ngữ; Book thiếu metadata
- [ ] `npm run build` thành công và `dist/` không đổi so với trước (so sánh danh sách trang và nội dung tủ sách, mục lục)
