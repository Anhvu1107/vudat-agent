# Vũ Đạt Agent 5.0

Trợ lý đăng bài cho xưởng Vũ Đạt trên Windows x64. Ứng dụng có thể lấy ảnh từ thư mục theo lịch, gắn logo, soạn nội dung từ mẫu và đăng lên trang cá nhân của bạn hoặc các nhóm đã chọn. Máy chạy cần có Chrome hoặc Edge và duy trì đăng nhập.

## Viết bài với Gemini

Trong bản mã nguồn này, bấm **Gemini** cạnh **Sản phẩm của xưởng**. Dán khóa API ngay trong ứng dụng và chọn **Lưu và viết thử**. Bật **Dùng Gemini cho Telegram và thư mục ảnh** nếu muốn áp dụng cho lịch mới. Mỗi lượt yêu cầu năm bài để dùng dần. Xem [5 bài Gemini viết về cửa kho lạnh](docs/5-bai-gemini-cua-kho-lanh.md). Ứng dụng chỉ đếm số lượt đã gọi trên máy. Google áp dụng [hạn mức theo dự án](https://aistudio.google.com/rate-limit). Xem [cách quản lý khóa, dữ liệu và chi phí](Huong-dan.md#viết-bài-với-gemini).

## Chọn nhóm Facebook và hẹn đăng qua Telegram

Trong chat riêng đã ghép, vào **Nơi đăng → Chọn nhóm Facebook**. Lọc các nhóm đã tham gia theo lĩnh vực, khu vực, tên hoặc mục yêu thích. Tích từng nhóm cho phép bán hàng, chọn ảnh và giờ Việt Nam. Bạn cũng có thể bắt đầu từ **Lịch đăng → Hẹn bài mới** để chọn ảnh trước. Khi đã hẹn, máy tự đăng đúng nội dung đã chọn dù điện thoại tắt. Đọc từng bản xem trước. Bấm **Viết bài khác** nếu muốn đổi nội dung và giữ nguyên ảnh, nơi đăng, giờ hẹn. Bấm **Xác nhận hẹn** dưới bản ưng ý để lưu. Bot có nút hủy cho lịch đã tạo từ Telegram. Máy Windows vẫn phải chạy Vũ Đạt và giữ kết nối. Xem [hướng dẫn hẹn một bài](Huong-dan.md#hẹn-một-bài-ngay-trong-telegram).

Chọn **Ảnh chờ → Xem mẫu bài** trong Telegram để duyệt các mặt hàng, tình huống bán hàng và ba giọng văn. Trên máy, bấm **Đổi mẫu** ở màn hình soạn. Xem [15 ví dụ ngắn](docs/15-mau-chao-hang.md). Quy tắc đặt tên và các nút được mô tả trong [hướng dẫn](Huong-dan.md). Các bài theo tình huống nằm trong `ui/scenarios.js`, tên sản phẩm và câu chào bán trong `ui/sales.js`, cách tránh lặp theo nơi đăng trong `lib/caption.cjs`.

Trong bản mã nguồn này, mở **VuDat-Lich.exe → Lịch đăng** để ghép bot và lưu tài khoản Facebook. Vào **Nơi đăng** để thêm trang cá nhân. Bàn phím Telegram có 6 mục cho phép chọn sản phẩm, gửi ảnh, xem thử bài có logo, kiểm tra lịch và mở bài đã đăng. Xem [cách thiết lập](Huong-dan.md). Mở **Hen-nhap-thu-muc.cmd** để hẹn thử một ảnh và dừng trước nút Đăng. Các bổ sung này chưa có trong gói 5.0 cũ.

## Dùng trên máy Windows

1. Tải **VuDat-Agent-5.0-Windows.zip** trong [Releases](https://github.com/Anhvu1107/vudat-agent/releases/tag/v5.0.0) và giải nén toàn bộ. Bản ZIP trong mục Releases có sẵn Node.js, thư viện, mô hình nhận diện ảnh và các tệp chạy.
2. Mở **VuDat-Lich.exe**. Trong **Thư mục ảnh**, dùng **Xem thử** để kiểm tra nội dung và logo trên máy.
3. **VuDat-DienNhap.exe** dùng để thử điền nháp một nhóm thật. Ảnh và nội dung có thể được chuyển lên Facebook khi điền nháp. Tool dừng trước khi bấm Đăng.

Xem [hướng dẫn sử dụng và chuyển máy](Huong-dan.md) cùng [đánh giá kỹ thuật bản 4.0](docs/Danh-gia-VuDat-Agent-4.0.md).

**Bản 5.0** kiểm tra danh tính, ngăn ảnh nháp cũ, phân biệt panel chưa rõ vật liệu, lưu tiến độ từng nhóm và hỗ trợ thêm giọng văn, sản phẩm, Ollama, sao lưu, Telegram và khởi động cùng Windows. Những tính năng kết nối và khởi động đều cần tự bật. Lưu nick trong **Lịch đăng** trước khi chạy thật. Kết quả kiểm thử dựa trên mô phỏng. Facebook có thể đổi giao diện. Thử nháp trước khi vận hành.

## Làm việc với mã nguồn

Trên Windows x64, cài Node.js 24 và npm. Giải nén gói Windows ở một thư mục khác, rồi chép thư mục `runtime` từ gói đó vào thư mục mã nguồn để bổ sung mô hình ONNX và thư viện nhận diện ảnh. Chạy trong PowerShell từ thư mục chứa `app.cjs`.

```powershell
npm.cmd ci
node --test --test-concurrency=2 test/*.test.cjs
node app.cjs
```

Nếu cần chạy nền, chép thêm `VuDat-Lich.exe` và `VuDat-DienNhap.exe` từ gói Windows vào thư mục chứa `app.cjs`. Mã nguồn hai tệp khởi động nằm trong [launcher](launcher).

| Thành phần | Vị trí |
| --- | --- |
| Điều phối ứng dụng | [app.cjs](app.cjs) |
| Lịch và chọn ảnh | [planner.cjs](lib/planner.cjs), [inbox.cjs](lib/inbox.cjs) |
| Nhận diện, nội dung và logo | [recognize.cjs](lib/recognize.cjs), [caption.cjs](lib/caption.cjs), [branding.js](ui/branding.js) |
| Thao tác nhóm | [browser.cjs](lib/browser.cjs) |
| Kiểm thử ngoại tuyến | [test](test) |

## Dữ liệu riêng

Giữ ảnh chờ đăng, hồ sơ trình duyệt, dữ liệu lịch và tệp chuyển máy ngoài Git. Ứng dụng lưu dữ liệu cá nhân trong `%LOCALAPPDATA%\VuDatAgent`. Khi chuyển máy, dùng tính năng **Chuyển máy** và đăng nhập lại Facebook.
