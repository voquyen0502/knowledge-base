# Knowledge Base

Thư viện sách cá nhân: sách được chuyển sang Markdown, dịch sang tiếng Việt và đọc trên một wiki được mã hoá.

## Language

**Book** (sách):
Một cuốn sách trong thư viện, gồm một trang giới thiệu và các chương, có một `slug` riêng.
_Avoid_: tài liệu, document

**Chapter** (chương):
Một trang đọc của sách, tương ứng một file Markdown.
_Avoid_: bài, page

**Source folder** (thư mục nguồn):
Thư mục Markdown của một cuốn sách, chưa vào thư viện, dùng làm đầu vào cho bước import.
_Avoid_: thư mục MinerU, raw

**Original** (bản gốc):
Văn bản của sách ở ngôn ngữ gốc, trước khi dịch.
_Avoid_: source text, bản nguồn

**Translation** (bản dịch):
Văn bản tiếng Việt của sách, đọc song song với bản gốc trên site (người đọc chuyển qua lại theo từng chương).
_Avoid_: bản Việt hoá

**Chunk** (đoạn dịch):
Phần của một chương được gửi dịch trong một lần; chương ngắn là một chunk duy nhất.
_Avoid_: segment, block, đoạn văn

**Translation guide** (hướng dẫn dịch):
Chỉ dẫn do chủ thư viện viết riêng cho từng cuốn sách (văn phong, thuật ngữ) để máy dịch theo.
_Avoid_: prompt, style guide

**Evaluation** (đánh giá bản dịch):
Việc chấm điểm bản dịch của vài chunk đầu tiên theo translation guide; dưới ngưỡng thì dừng và báo chủ thư viện chỉnh lại translation guide.
_Avoid_: review, QA
