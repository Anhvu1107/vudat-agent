# Vũ Đạt Agent 5.0

Trợ lý đăng bài cho xưởng Vũ Đạt trên Windows x64. Ứng dụng có thể lấy ảnh từ thư mục theo lịch, gắn logo, soạn nội dung từ mẫu và đăng vào các nhóm đã chọn. Máy chạy cần có Chrome hoặc Edge và duy trì đăng nhập.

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
