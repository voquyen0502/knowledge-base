# Spec: Site song ngữ (phần 1)

Thuật ngữ theo `GLOSSARY.md` (Book, Chapter, Original, Translation, Source folder). Quyết định bố cục theo ADR `docs/adr/0001-bilingual-book-layout.md`.

## Problem Statement

Hiện mỗi Book trên site chỉ có một ngôn ngữ: khi dịch xong, Translation thay thế Original. Chủ thư viện đọc bản tiếng Việt nhưng thường muốn đối chiếu câu gốc tiếng Anh (thuật ngữ, câu khó, chỗ nghi dịch sai), và hiện không có cách nào làm việc đó trên site. Ngoài ra, các Book tiếng Anh chưa dịch và các Book đã dịch nằm theo hai kiểu khác nhau, nên việc dịch máy sau này (phần 2) sẽ phải di chuyển file và đổi URL mỗi khi một Book được dịch.

## Solution

Mỗi Book giữ cả Original (`en`) lẫn Translation (`vi`) như hai phiên bản ngang hàng của cùng các Chapter. Người đọc chuyển EN ⇄ VI bằng một nút trên header, giữ nguyên chỗ đang đọc. Chapter chưa dịch chỉ có bản `en` và vẫn đọc được bình thường. URL của mọi Chapter cố định từ nay, URL cũ chuyển hướng sang URL mới. Giao diện site vẫn là tiếng Việt. Import một Book mới chỉ tạo bản `en`; việc dịch thuộc phần 2.

## User Stories

1. Là người đọc, tôi muốn chuyển từ bản tiếng Việt sang bản gốc tiếng Anh của Chapter đang đọc chỉ bằng một chạm trên header, để đối chiếu câu gốc.
2. Là người đọc, tôi muốn sau khi chuyển ngôn ngữ thì trang mở đúng mục (heading) tôi đang đọc, để không phải tìm lại.
3. Là người đọc, tôi muốn chuyển ngược từ EN về VI cũng giữ đúng mục, để đối chiếu qua lại nhiều lần.
4. Là người đọc, tôi muốn nút EN/VI chỉ hiện ở Chapter có cả hai bản, để không bấm vào một trang không tồn tại.
5. Là người đọc, tôi muốn nút cho biết ngôn ngữ hiện tại và ngôn ngữ sẽ chuyển sang, để biết mình đang đọc bản nào.
6. Là người đọc, tôi muốn site nhớ ngôn ngữ tôi chọn lần gần nhất trên thiết bị này, để lần sau mở sách đúng ngôn ngữ đó.
7. Là người đọc, tôi muốn khi mở một Chapter từ trang giới thiệu sách, Chapter mở bằng bản `vi` nếu đã dịch (hoặc ngôn ngữ tôi đã chọn), nếu không thì bản `en`.
8. Là người đọc, tôi muốn mục lục bên trái chỉ liệt kê các Chapter của ngôn ngữ đang đọc, để không thấy mỗi Chapter hai lần.
9. Là người đọc, tôi muốn mục lục `vi` vẫn liệt kê đủ mọi Chapter, Chapter chưa dịch có nhãn "EN" và dẫn sang bản gốc, để mục lục luôn đầy đủ.
10. Là người đọc, tôi muốn các bookmark và link cũ dạng `/books/<slug>/<chapter>/` vẫn mở được đúng Chapter, để không mất các link đã lưu.
11. Là người đọc, tôi muốn link cũ chuyển sang bản `vi` nếu Chapter đã dịch, nếu không thì sang bản `en`.
12. Là người đọc, tôi muốn trang giới thiệu sách hiện tên sách và tác giả theo bản gốc, mô tả bằng tiếng Việt nếu đã dịch, để nhận ra sách đúng như tên thật.
13. Là người đọc, tôi muốn danh sách Chapter trên trang giới thiệu sách hiện theo ngôn ngữ tôi đang chọn, kèm nhãn "EN" cho Chapter chưa dịch.
14. Là người đọc, tôi muốn nút "Bắt đầu đọc"/"Đọc tiếp" mở đúng Chapter ở đúng ngôn ngữ, để tiếp tục liền mạch.
15. Là người đọc, tôi muốn tiến độ đọc tính theo Chapter, đọc bản EN hay VI đều được tính, để đối chiếu ngôn ngữ không làm sai tiến độ.
16. Là người đọc, tôi muốn tiến độ đọc trước khi đổi URL được giữ lại, để không mất dấu các Chapter đã đọc.
17. Là người đọc, tôi muốn trang in của sách in bản tiếng Việt (Chapter chưa dịch thì in bản gốc), để có một bản PDF tiếng Việt đầy đủ.
18. Là người đọc, tôi muốn có trang in riêng cho toàn bộ bản gốc tiếng Anh, để có PDF bản gốc.
19. Là người đọc, tôi muốn tìm kiếm thấy kết quả ở cả hai ngôn ngữ, mỗi kết quả có nhãn EN hoặc VI, để tìm theo thuật ngữ tiếng Anh lẫn tiếng Việt.
20. Là người đọc, tôi muốn "Lưu để đọc offline" lưu cả hai ngôn ngữ của sách, để đối chiếu được cả khi không có mạng.
21. Là người đọc, tôi muốn trang bản gốc được đánh dấu `lang="en"` và bản dịch `lang="vi"`, để tách từ, đọc màn hình và footnote popover hoạt động đúng ngôn ngữ.
22. Là người đọc, tôi muốn thời gian đọc của mỗi Chapter tính theo ngôn ngữ của bản đang hiện, để ước lượng đúng.
23. Là người đọc, tôi muốn giao diện site (menu, nút, cài đặt) luôn là tiếng Việt dù đang đọc bản gốc, để không bị đổi ngôn ngữ giao diện.
24. Là người đọc, tôi muốn ảnh, bảng, công thức và footnote hiển thị như nhau ở cả hai bản, để đối chiếu hình vẽ không bị lệch.
25. Là người đọc, tôi muốn mọi trang Chapter ở cả hai ngôn ngữ vẫn được mã hoá như hiện nay, để nội dung không bị lộ.
26. Là người đọc, tôi muốn trang chủ và tủ sách không đổi cách hiển thị, ngoài việc mở đúng ngôn ngữ.
27. Là chủ thư viện, tôi muốn mỗi Book có Original trong `en/` và Translation trong `vi/` cạnh một trang giới thiệu chung, để cấu trúc mọi Book giống nhau.
28. Là chủ thư viện, tôi muốn URL của một Chapter không đổi khi Book được dịch, để link luôn ổn định.
29. Là chủ thư viện, tôi muốn `./add-book` và import Source folder ghi Chapter vào `en/` và không dịch, để việc dịch tách hẳn sang phần 2.
30. Là chủ thư viện, tôi muốn ảnh của Book được dùng chung cho hai ngôn ngữ, để không phải lưu ảnh hai lần.
31. Là chủ thư viện, tôi muốn một lần chuyển dữ liệu đưa các Book hiện có sang bố cục mới, để không phải di chuyển tay.
32. Là chủ thư viện, tôi muốn lần chuyển dữ liệu chứng minh nội dung mỗi Chapter không đổi (chỉ khác đường dẫn ảnh), để yên tâm không mất chữ nào.
33. Là chủ thư viện, tôi muốn ba Book tiếng Anh (Release It!, AI Engineering, A Philosophy of Software Design) chuyển thành bản `en` không có bản `vi`.
34. Là chủ thư viện, tôi muốn AI Agents in Depth có đủ cả hai bản: bản `vi` hiện có và bản `en` lấy từ Original trong lịch sử git của repo `ai-agent-book`.
35. Là chủ thư viện, tôi muốn The Mom Test giữ bản `vi` hiện có, và bổ sung bản `en` sau khi có PDF gốc, để không phải dịch lại.
36. Là chủ thư viện, tôi muốn một Chapter `vi` không có Chapter `en` tương ứng (như The Mom Test hiện nay) vẫn hiển thị bình thường, chỉ không có nút chuyển.
37. Là chủ thư viện, tôi muốn build báo lỗi rõ ràng khi hai bản của một Chapter lệch cấu trúc (số heading khác nhau), để nút chuyển giữ vị trí không bao giờ nhảy sai.
38. Là chủ thư viện, tôi muốn một bước kiểm tra sau build xác nhận đủ trang, chuyển hướng và link EN/VI, để biết site đúng trước khi deploy.
39. Là chủ thư viện, tôi muốn ngôn ngữ của Book (`book.lang`) không còn phải khai báo tay, mà suy ra từ các bản đang có, để không có hai nguồn sự thật.
40. Là chủ thư viện, tôi muốn README mô tả bố cục mới và cách import, để lần sau không phải hỏi lại.

## Implementation Decisions

- **Bố cục nội dung** (theo ADR 0001): mỗi Book là một thư mục gồm trang giới thiệu chung, thư mục `en/` (Original), thư mục `vi/` (Translation) và thư mục ảnh dùng chung ở cấp Book. Một Chapter được nhận diện bằng tên file (slug) giống nhau ở hai thư mục ngôn ngữ. URL Chapter: `/books/<slug>/<lang>/<chapter>/`. Trang giới thiệu Book giữ URL `/books/<slug>/`.
- **Mô hình Book** (module danh sách sách hiện có) là nguồn duy nhất cho mọi tính năng. Mỗi Book có danh sách Chapter theo thứ tự; mỗi Chapter có slug, thứ tự, và một hoặc hai phiên bản (`en`, `vi`), mỗi phiên bản có tiêu đề, URL, thời gian đọc, số heading. Book có thêm: ngôn ngữ có mặt, Chapter nào đã dịch. Phần logic thuần (danh sách entry → Book) tách khỏi phần đọc content collection để test được.
- **Thứ tự Chapter** lấy từ `sidebar.order` trong frontmatter như hiện nay; bản `en` là chuẩn, bản `vi` theo thứ tự của `en` cùng slug. Book chỉ có `vi` (The Mom Test) dùng thứ tự của `vi`.
- **`book.lang`** trong frontmatter bị bỏ, thay bằng ngôn ngữ suy ra từ các phiên bản có mặt. Tủ sách hiển thị nhãn ngôn ngữ theo dữ liệu suy ra (ví dụ "Tiếng Anh · Tiếng Việt", hoặc "Tiếng Anh" nếu chưa dịch).
- **Mục lục** (component sidebar tuỳ biến hiện có): với mỗi Book, chỉ liệt kê Chapter của ngôn ngữ trang đang xem; ở ngôn ngữ `vi`, Chapter chưa dịch hiện bằng tiêu đề bản `en`, nhãn "EN", link sang bản `en`. Trang giới thiệu Book và trang không thuộc Book dùng ngôn ngữ đã nhớ.
- **Nút EN/VI** nằm trên header, cạnh nút "Tùy chỉnh hiển thị". Chỉ render khi Chapter có cả hai bản. Khi bấm: ghi ngôn ngữ đã chọn vào localStorage, xác định heading gần nhất phía trên vị trí đọc theo thứ tự (index) trong trang, mở URL bản kia kèm chỉ số heading; trang đích cuộn tới heading cùng thứ tự. Hai bản có số heading khác nhau là lỗi build (không có chế độ fallback).
- **Ngôn ngữ ưu tiên** lưu trong localStorage cùng nhóm với cài đặt đọc. Link Chapter trên trang giới thiệu Book và tủ sách được render theo mặc định (`vi` nếu có, ngược lại `en`) và được script phía client đổi sang ngôn ngữ đã nhớ khi Chapter đó có bản ấy.
- **Chuyển hướng URL cũ**: mỗi Chapter hiện có sinh một trang chuyển hướng tại URL cũ, trỏ tới bản `vi` nếu có, ngược lại bản `en`. Danh sách chuyển hướng tính từ mô hình Book lúc build (không phải danh sách tay). Các trang này nằm dưới `books/` nên được mã hoá như mọi trang khác.
- **Tiến độ đọc**: khoá lưu đổi từ URL sang định danh Chapter (`<slug>/<chapter>`), không phụ thuộc ngôn ngữ. Lần đầu chạy, script phía client chuyển các bản ghi cũ (khoá là URL cũ) sang khoá mới rồi lưu lại; bản ghi không khớp Chapter nào được giữ nguyên, không xoá.
- **Trang in**: trang in của Book in bản `vi` với fallback `en` theo từng Chapter; thêm trang in bản gốc tại `/books/<slug>/en/print/`. Cùng một template, tham số là ngôn ngữ.
- **Tìm kiếm**: chỉ mục gồm mọi phiên bản; mỗi trang trong chỉ mục mang ngôn ngữ; kết quả hiện nhãn EN/VI.
- **Đọc offline**: danh sách file offline của một Book gồm trang của cả hai ngôn ngữ và ảnh dùng chung.
- **`lang` của nội dung**: vùng nội dung Chapter mang `lang` theo phiên bản (`en`/`vi`), thay cho `book.lang` hiện nay; phần UI chèn vào vẫn `lang="vi"`.
- **Import** (`import_book.py`, `./add-book`): ghi Chapter vào `en/`, ảnh vào thư mục ảnh dùng chung, link ảnh trong Chapter trỏ lên một cấp. Kiểm tra round-trip hiện có được cập nhật theo vị trí mới. Không có bước dịch.
- **Script chuyển dữ liệu** (chạy một lần, Python, theo kiểu `import_book.py`): với mỗi Book hiện có, chuyển Chapter vào `en/` hoặc `vi/` theo ngôn ngữ hiện tại của Book, chuyển ảnh lên thư mục dùng chung, viết lại link ảnh tương đối, bỏ `book.lang`. Có `--dry-run` liệt kê mọi thay đổi và kiểm tra đảo ngược: nội dung mỗi Chapter sau khi đảo ngược phép viết lại link ảnh phải giống từng byte với bản trước khi chuyển; lệch là exit 1.
- **Original của AI Agents in Depth**: lấy từ lịch sử git của repo `ai-agent-book` (thư mục Original tiếng Anh ở HEAD), đọc qua `git show`, không sửa repo đó. Đưa qua import để có cùng chuẩn hoá (frontmatter, tiền tệ, link) như các Book khác, ghép slug Chapter với bản `vi` hiện có theo thứ tự chương; số heading hai bản phải khớp, Chapter không khớp được báo cáo và không ghép.
- **Kiểm tra sau build** (script Node mới, chạy trong `build:secure` trước bước mã hoá, theo kiểu `verify-encryption.mjs`): mọi phiên bản của mọi Chapter có trang; mọi URL cũ có trang chuyển hướng tới đích tồn tại; link EN/VI của mọi Chapter có hai bản trỏ tới trang tồn tại; mỗi Book có trang in `vi` và, nếu có bản `en`, trang in `en`; không trang Chapter nào có link nội bộ trỏ tới trang không tồn tại.

## Testing Decisions

- Test kiểm tra hành vi bên ngoài (Book và Chapter nhận được, trang nào tồn tại, link trỏ đi đâu), không kiểm tra cách cài đặt bên trong.
- **Mô hình Book**: test đơn vị bằng `node:test` (không thêm thư viện) trên phần logic thuần, dùng danh sách entry giả: Book chỉ `en`; Book đủ hai bản; Book chỉ `vi`; Book dịch dở (một số Chapter có `vi`); thứ tự theo `sidebar.order`; hai bản lệch số heading thì báo lỗi; ngôn ngữ suy ra đúng.
- **Site sau build**: script kiểm tra `dist/` mô tả ở trên là test tích hợp chính; prior art là `scripts/verify-encryption.mjs`. Chạy trên site thật với dữ liệu thật sau khi chuyển.
- **Script chuyển dữ liệu**: kiểm tra đảo ngược từng byte ngay trong script (prior art: kiểm tra round-trip của `import_book.py`), chạy `--dry-run` để chủ thư viện duyệt trước khi chạy thật.
- **Tiến độ đọc**: test đơn vị cho hàm chuyển bản ghi cũ sang khoá mới (pure function: store cũ + danh sách Chapter → store mới).
- **Kiểm tra tay trên điện thoại**: nút EN/VI giữ đúng mục, mục lục đổi theo ngôn ngữ, link cũ mở đúng trang, tiến độ đọc cũ còn nguyên.

## Out of Scope

- Tool dịch máy, chạy theo lịch, Evaluation (phần 2, spec riêng).
- Bản `en` của The Mom Test (chờ PDF gốc; khi có thì import vào `en/` bằng quy trình thường).
- Giao diện tiếng Anh, i18n của Starlight, chế độ song song từng đoạn (theo ADR 0001).
- Ngôn ngữ thứ ba.
- Đồng bộ tiến độ đọc hoặc ngôn ngữ đã chọn giữa các thiết bị.

## Further Notes

- Tất cả URL Chapter đổi một lần khi chuyển dữ liệu; chuyển hướng giữ link cũ, tiến độ đọc được chuyển phía client.
- Giới hạn đã biết của mã hoá (ảnh không mã hoá, URL lộ qua cấu trúc thư mục) không đổi; số trang mã hoá tăng theo số Chapter đã dịch.
- Pilot của phần 2 (cấu trúc context, model chấm) vẫn chạy ban đêm, độc lập với spec này.
