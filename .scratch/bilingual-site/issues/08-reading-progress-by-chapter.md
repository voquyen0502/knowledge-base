# 08: Tiến độ đọc tính theo Chapter

**What to build:** Tiến độ đọc được lưu theo định danh Chapter (`<slug>/<chapter>`), không phụ thuộc ngôn ngữ: đọc bản EN hay VI đều cập nhật cùng một bản ghi. Lần đầu mở site sau khi đổi URL, trình duyệt chuyển các bản ghi cũ (khoá là URL cũ) sang khoá mới; bản ghi không khớp Chapter nào được giữ nguyên. Xem spec `.scratch/bilingual-site/spec.md` (Tiến độ đọc).

**Blocked by:** 03 (Chuyển nốt các Book còn lại và bỏ hỗ trợ bố cục cũ).

**Status:** ready-for-agent

- [ ] Hàm chuyển bản ghi là pure function (store cũ + danh sách Chapter → store mới), có test `node:test`: khoá cũ khớp, khoá đã mới, khoá không khớp, hai khoá cũ cùng Chapter (giữ bản ghi đọc xa hơn / mới hơn)
- [ ] Việc chuyển chạy một lần và không chạy lại khi store đã ở dạng mới
- [ ] Tủ sách, trang giới thiệu Book, dấu ✓ trong mục lục và "Đọc tiếp" dùng khoá mới
- [ ] Kiểm tra tay: tiến độ đọc trước khi đổi URL vẫn hiện sau khi deploy
