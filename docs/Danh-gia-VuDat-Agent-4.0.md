# Đánh giá Vũ Đạt Agent 4.0

**Khuyến nghị cho xưởng** — Có thể dùng bản này để xem thử và thử điền nháp khi có người kiểm tra. Nên sửa lỗi gửi kèm ảnh cũ và ghi sai loại panel trước khi cho tự đăng lúc đi vắng.

Đã chạy lại 19 bài kiểm thử có sẵn, cả 19 đều đạt. Các tình huống bổ sung dưới đây dùng dữ liệu tạm, trang nhóm mô phỏng hoặc gọi trực tiếp hàm nghiệp vụ. Chưa xác nhận luồng đăng trên tài khoản Facebook thật. Các thử nghiệm bổ sung chưa được đưa vào bộ kiểm thử của ứng dụng.

## Đối chiếu yêu cầu

| Mong muốn | Bản 4.0 hiện làm được | Giới hạn cần biết |
| --- | --- | --- |
| Tool riêng cho một người, chi phí thấp | Chạy độc lập trên Windows x64 với Chrome hoặc Edge. Luồng thư mục không cần API trả phí. | Máy chạy cần thức, có mạng, còn phiên Windows và Facebook. Sau khi Windows khởi động lại, phải mở lại ứng dụng. |
| Chỉ bỏ ảnh vào một thư mục | Đến giờ lấy một ảnh hợp lệ, ưu tiên thời điểm tạo file trên máy, bỏ qua bản sao giống hệt và giữ ảnh gốc. | Thời điểm tạo file có thể khác thời điểm thả vào thư mục khi di chuyển ảnh. Ảnh đã nén lại có thể được tính là ảnh mới. |
| Logo Vũ Đạt | Chọn vị trí theo vùng ít chi tiết và tương phản, giữ logo trên bản xuất có dấu nhận dạng. | Ảnh đã gắn logo bằng phần mềm khác có thể bị chèn thêm lần nữa. |
| Viết bài theo sản phẩm | Ưu tiên tên file, đối chiếu mẫu xưởng, dùng AI trên máy cho ảnh chưa rõ tên. Phối câu bán hàng theo mặt hàng và số Zalo. | Một nội dung dùng chung cho các nhóm trong lượt. AI viết lại qua Ollama chỉ có ở màn soạn tay. Mẫu có giới hạn, hết tổ hợp sẽ dừng. |
| Đúng giờ đăng nhiều nhóm bằng nick cá nhân | Có lịch tuần theo giờ Việt Nam, chọn nhóm một lần, chạy nền, lịch sử và dừng khi gặp cảnh báo. | Chưa đối chiếu danh tính đang đăng với nick người dùng đã chọn. Chưa thử thành công trọn luồng trên nhóm thật. |
| Chuyển máy | Có gói chuyển được mã hóa, giữ nhóm, lịch, lịch sử và mã ảnh đã dùng. | Chép riêng ảnh gốc, đăng nhập Facebook lại, chọn thư mục và bật lại. Hai máy không đồng bộ trực tiếp. |

## Kết quả kiểm tra bổ sung

### 1. Có thể lẫn ảnh nháp cũ vào bài mới

**Đã tái hiện.** Khung soạn giả lập có sẵn một ảnh panel và ô chữ trống. Khi đưa vào một ảnh cửa, trình xử lý vẫn bấm Đăng mô phỏng với hai ảnh và trả về trạng thái thành công.

- Vị trí ở `VuDat-Agent/lib/browser.cjs`, dòng 65–81 và 111–141. Code lấy số ảnh ban đầu làm mốc rồi chỉ yêu cầu số ảnh tăng đủ. Ảnh trong toàn hộp thoại có thể bao gồm cả ảnh đại diện.
- Cần phân biệt khu vực tệp đính kèm và ảnh giao diện. Dừng trước khi tải nếu có tệp từ trước. Xác nhận lại đúng số tệp dự kiến ngay trước khi gửi. Nếu không xác định được vùng đính kèm thì dừng.
- Kiểm thử cần có cả hai trường hợp. Một ảnh nháp cũ phải chặn đăng. Một ảnh đại diện nằm ngoài khu vực đính kèm phải cho phép tiếp tục.

### 2. Có thể viết sai vật liệu

**Đã tái hiện.** Cả `Panel-PU.jpg` và `Panel-PIR.jpg` đều được chọn vào nhóm panel, sau đó nội dung ghi EPS. Tên `Cua-304.jpg` và `Cua-430.jpg` được xử lý đúng. Tên ghi cả hai mác cửa đã bị chặn.

- Vị trí ở `VuDat-Agent/lib/recognize.cjs`, dòng 33–60 và `VuDat-Agent/lib/caption.cjs`, dòng 18–22. Bộ nhận diện chỉ có một loại panel và các câu mô tả mặc định ghi EPS.
- Nên tách loại sản phẩm và vật liệu. Chỉ ghi EPS khi có căn cứ. Với vật liệu ngoài danh mục đã xác nhận, bỏ qua ảnh và báo rõ tên file cho người dùng.

### 3. Chưa có bước xác nhận đúng danh tính người đăng

**Đánh giá từ code.** `lib/browser.cjs`, dòng 6–24 và 134–141 kiểm tra đường dẫn nhóm, cảnh báo và nội dung. Trong `lib/inbox.cjs`, dòng 18–25, cấu hình chưa lưu tài khoản cần dùng để đối chiếu. Nếu đổi nick trong trình duyệt riêng, tool chưa có cơ sở kiểm tra đó có phải nick đã được chủ xưởng chọn hay không.

Nên lưu danh tính đã xác nhận khi bật lịch. Đối chiếu tại khung soạn trước khi đưa ảnh lên và trước khi gửi. Dừng nếu không đọc được hoặc không khớp.

### 4. Đăng dở một lượt nhiều nhóm

**Đã tái hiện bằng kết quả gửi giả lập.** Chọn A, B, C. A thành công, B lỗi trước khi bấm đăng, C chưa chạy. Tool tạm dừng và đánh dấu cả ảnh đã dùng. Lịch sử có A và B. Xem thử lần sau không chọn lại ảnh đó cho C.

- Vị trí ở `app.cjs`, dòng 116–148 và `lib/inbox.cjs`, dòng 138–153. Một cờ chung cho biết đã có nhóm bắt đầu gửi. Cách này giảm gửi trùng nhưng không lưu đủ tiến độ để tiếp tục các nhóm còn thiếu.
- Nên lưu danh sách đích cùng kết quả từng nhóm theo mỗi bài. Khi tiếp tục sau khi kiểm tra lỗi, chỉ xử lý nhóm chắc chắn chưa gửi. Giữ riêng nhóm đã đăng, chờ duyệt hoặc chưa rõ kết quả.

### 5. Xử lý gián đoạn chưa nhất quán

**Đã tái hiện với dữ liệu lịch mẫu.** Khi khởi động lại sau khi một bài hẹn riêng bị ngắt, bài đó chuyển sang đã dừng, bài tương lai vẫn chờ và lịch chung vẫn bật. Trong trường hợp tương tự, luồng thư mục có đánh dấu đang gửi sẽ tạm dừng lịch chung.

- So sánh `lib/planner.cjs`, dòng 19–23, 82–86 với `lib/inbox.cjs`, dòng 70–75, 149–154.
- Nên thống nhất cách dừng khi có lượt chưa rõ kết quả và giữ nguyên các bài chờ. Sau đó mới cân nhắc tính năng tự khởi động lại cùng Windows.

## Code dễ sửa đến đâu

**Dễ sửa từng phần.** Việc tính giờ Việt Nam nằm ở `ui/slots.js`, xử lý logo ở `ui/branding.js`, nhận diện ở `lib/recognize.cjs`, câu bán hàng ở `lib/caption.cjs`, thao tác nhóm ở `lib/browser.cjs`. Có thể kiểm thử lịch bằng đồng hồ mô phỏng và thay hàm gửi bằng hàm thử.

**Khó sửa luồng xuyên suốt.** `app.cjs` vừa quản lý trình duyệt, vừa điều phối đăng và tiếp nhận lệnh giao diện. `ui/ui.js` chứa nhiều trạng thái dùng chung với `ui/planning.js` và `ui/inbox.js`. Quy tắc dừng, đánh dấu ảnh và tiếp tục nằm ở nhiều tệp. Dữ liệu sản phẩm cũng phân tán giữa `ui/catalog.js`, `lib/recognize.cjs` và `lib/caption.cjs`.

## Thứ tự sửa đề xuất

1. Viết kiểm thử tự động cho năm tình huống trên. Sửa bước kiểm tra ảnh, danh tính và vật liệu trước.
2. Dùng chung một quy trình gửi và lưu kết quả từng nhóm cho cả bài hẹn riêng lẫn bài lấy từ thư mục. Giữ hai cách chọn bài riêng biệt.
3. Gom dữ liệu sản phẩm, vật liệu, tên thường dùng và mẫu câu. Để việc đổi nội dung bán hàng không cần chạm vào logic gửi Facebook.
4. Kiểm tra một nhóm thật bằng chế độ điền nháp, dừng trước nút Đăng. Kiểm tra người đăng, tên nhóm, ảnh, nội dung và vị trí logo. Kết quả này chỉ xác nhận được bước điền nháp. Cần một lần đăng có chủ đích, được người dùng cho phép riêng, để kiểm tra bước nhận kết quả thật.
