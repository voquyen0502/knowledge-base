# 02: Tracer bullet: Release It! chuyển sang bố cục `en/`

**What to build:** Release It! được đọc ở URL mới `/books/release-it/en/<chapter>/`, với Original trong thư mục `en/` và ảnh dùng chung ở cấp Book (theo ADR `docs/adr/0001-bilingual-book-layout.md`). Link cũ `/books/release-it/<chapter>/` chuyển hướng sang URL mới. Các Book khác vẫn ở bố cục cũ và hiển thị như trước: mô hình Book đọc được cả hai bố cục (bước expand). Có script chuyển dữ liệu một lần và script kiểm tra sau build. Xem spec `.scratch/bilingual-site/spec.md` (Bố cục nội dung, Script chuyển dữ liệu, Chuyển hướng URL cũ, Kiểm tra sau build).

**Blocked by:** 01 (Tách phần logic của mô hình Book).

**Status:** ready-for-agent

- [ ] Script chuyển dữ liệu (Python) nhận slug Book và ngôn ngữ đích; `--dry-run` liệt kê mọi file di chuyển và mọi link ảnh viết lại
- [ ] Script kiểm tra đảo ngược: nội dung mỗi Chapter sau khi đảo ngược phép viết lại link ảnh giống từng byte bản trước khi chuyển; lệch thì exit 1
- [ ] Release It! được chuyển: Chapter trong `en/`, ảnh trong thư mục ảnh dùng chung, link ảnh trỏ đúng
- [ ] Mô hình Book nhận diện Chapter theo slug với phiên bản `en`; Book ở bố cục cũ vẫn được đọc đúng; có test cho cả hai bố cục
- [ ] Mục lục, trang giới thiệu Book, tủ sách hiển thị Release It! như trước, link dẫn tới URL mới
- [ ] Mỗi Chapter của Release It! có trang chuyển hướng tại URL cũ, tính từ mô hình Book lúc build
- [ ] Script kiểm tra sau build (chạy trong `build:secure` trước bước mã hoá) xác nhận: mọi phiên bản Chapter có trang, mọi URL cũ chuyển hướng tới trang tồn tại, không link nội bộ nào trong trang Chapter trỏ tới trang không tồn tại
- [ ] `npm run build:secure` thành công, verify-encryption vẫn pass
