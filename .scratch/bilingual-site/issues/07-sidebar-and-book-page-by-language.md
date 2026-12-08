# 07: Mục lục và trang giới thiệu Book theo ngôn ngữ

**What to build:** Mục lục bên trái chỉ liệt kê Chapter của ngôn ngữ đang đọc; ở ngôn ngữ `vi`, Chapter chưa dịch hiện tiêu đề bản gốc, nhãn "EN" và dẫn sang bản `en`. Trang giới thiệu Book giữ tên sách và tác giả theo bản gốc, mô tả bằng tiếng Việt nếu đã dịch, danh sách Chapter theo ngôn ngữ đã nhớ (nhãn "EN" cho Chapter chưa dịch). Nút "Bắt đầu đọc"/"Đọc tiếp" và link Chapter trên tủ sách mở đúng ngôn ngữ: ngôn ngữ đã nhớ nếu Chapter có bản ấy, nếu không thì `vi` khi có, ngược lại `en`. Xem spec `.scratch/bilingual-site/spec.md` (Mục lục, Ngôn ngữ ưu tiên).

**Blocked by:** 05 (AI Agents in Depth có bản gốc).

**Status:** ready-for-agent

- [ ] Mục lục ở trang `en` của AI Agents chỉ có Chapter `en`; ở trang `vi` chỉ có Chapter `vi`
- [ ] Book chỉ có `en` (Release It!) hiện mục lục `en` bình thường ở mọi nơi
- [ ] Chapter chưa dịch hiện trong mục lục `vi` với nhãn "EN" và link bản `en` (có test trên mô hình Book với Book dịch dở)
- [ ] Trang giới thiệu Book: danh sách Chapter và nút đọc theo ngôn ngữ đã nhớ, đổi phía client mà không cần build lại
- [ ] Link render mặc định (không JS) theo quy tắc `vi` nếu có, ngược lại `en`
- [ ] Mô tả Book tiếng Việt khi đã dịch; tên sách và tác giả theo bản gốc
