# 06: Nút EN/VI trên header

**What to build:** Ở Chapter có cả hai phiên bản, header có nút EN/VI cạnh nút "Tùy chỉnh hiển thị". Bấm nút mở phiên bản kia của Chapter và cuộn tới heading cùng thứ tự với heading đang đọc. Ngôn ngữ vừa chọn được nhớ trên thiết bị (localStorage, cùng nhóm cài đặt đọc). Chapter chỉ có một phiên bản không có nút. Xem spec `.scratch/bilingual-site/spec.md` (Nút EN/VI, Ngôn ngữ ưu tiên).

**Blocked by:** 05 (AI Agents in Depth có bản gốc).

**Status:** ready-for-agent

- [ ] Nút hiện ở mọi Chapter có hai phiên bản, không hiện ở Chapter một phiên bản, trang giới thiệu Book, tủ sách
- [ ] Nút cho biết ngôn ngữ hiện tại và ngôn ngữ sẽ chuyển sang; có nhãn truy cập (aria-label) tiếng Việt
- [ ] Chuyển EN → VI và VI → EN giữ đúng heading theo thứ tự (kiểm tra tay ở đầu, giữa, cuối một Chapter dài)
- [ ] Ngôn ngữ đã chọn được ghi vào localStorage
- [ ] Script kiểm tra sau build xác nhận link EN/VI của mọi Chapter hai phiên bản trỏ tới trang tồn tại
- [ ] Hoạt động trên mobile (vùng chạm tối thiểu 44px) và sau khi trang được giải mã bởi StatiCrypt
