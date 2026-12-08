# 09: Trang in, tìm kiếm và đọc offline theo ngôn ngữ

**What to build:** Các tính năng phụ hoạt động với cả hai ngôn ngữ. Trang in `/books/<slug>/print/` in bản `vi` với fallback `en` theo từng Chapter, thêm trang in bản gốc `/books/<slug>/en/print/` (cùng template, tham số ngôn ngữ). Tìm kiếm đánh chỉ mục mọi phiên bản, mỗi kết quả có nhãn EN hoặc VI. "Lưu để đọc offline" lưu trang của cả hai ngôn ngữ và ảnh dùng chung. Xem spec `.scratch/bilingual-site/spec.md` (Trang in, Tìm kiếm, Đọc offline).

**Blocked by:** 05 (AI Agents in Depth có bản gốc).

**Status:** ready-for-agent

- [ ] Trang in `vi` của AI Agents in bản `vi`; trang in của Book chỉ có `en` in bản `en`; trang in `en` tồn tại cho mọi Book có bản `en`
- [ ] Script kiểm tra sau build xác nhận đủ trang in theo ngôn ngữ
- [ ] Chỉ mục tìm kiếm có trang của cả hai phiên bản, mỗi trang mang ngôn ngữ; kết quả hiện nhãn EN/VI
- [ ] Tìm một thuật ngữ tiếng Anh ra kết quả ở cả hai bản của AI Agents (kiểm tra tay)
- [ ] Danh sách file offline của một Book gồm trang `en`, trang `vi` và ảnh dùng chung; offline-assets không báo thiếu file
- [ ] `npm run build:secure` thành công
