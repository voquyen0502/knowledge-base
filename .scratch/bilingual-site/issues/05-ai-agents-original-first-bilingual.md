# 05: AI Agents in Depth có bản gốc: Book song ngữ đầu tiên

**What to build:** AI Agents in Depth có cả Original (`en/`) lẫn Translation (`vi/`). Original lấy từ lịch sử git của repo `ai-agent-book` (thư mục Original tiếng Anh ở HEAD, đọc bằng `git show`, không sửa repo đó), đưa qua quy trình import để có cùng chuẩn hoá, rồi ghép với Chapter `vi` hiện có theo thứ tự chương. Mô hình Book ghép hai phiên bản theo slug và báo lỗi build khi hai phiên bản của một Chapter có số heading khác nhau. Xem spec `.scratch/bilingual-site/spec.md` (Original của AI Agents in Depth, Mô hình Book).

**Blocked by:** 03 (Chuyển nốt các Book còn lại), 04 (Import ghi vào `en/`).

**Status:** ready-for-agent

- [ ] Original được trích từ `ai-agent-book` bằng `git show` vào một Source folder tạm, import vào `en/` với slug Chapter trùng slug bản `vi`
- [ ] Báo cáo ghép: mỗi Chapter ghép được hay không, số heading hai bản; Chapter lệch heading không được ghép và được liệt kê để chủ thư viện quyết định
- [ ] Mô hình Book có Chapter hai phiên bản; Book có các ngôn ngữ `en` và `vi`; có test cho Book đủ hai bản, Book dịch dở, và lỗi khi lệch số heading
- [ ] Trang `/books/ai-agents-in-depth/en/<chapter>/` hiển thị Original; trang `vi` không đổi; URL cũ vẫn chuyển hướng sang `vi`
- [ ] Ảnh dùng chung hiển thị đúng ở cả hai phiên bản
- [ ] `npm run build:secure` thành công
