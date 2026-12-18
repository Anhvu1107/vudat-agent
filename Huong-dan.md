# Trợ lý đăng bài Vũ Đạt 5.0

## Thiết lập khi nâng cấp

- Giải nén bộ 5.0 vào thư mục mới, đóng bản cũ rồi chạy **VuDat-Lich.exe**. Dùng cùng người dùng Windows sẽ giữ hồ sơ ở %LOCALAPPDATA%\\VuDatAgent. Kiểm tra đường dẫn ảnh cũ trước khi xóa hoặc di chuyển thư mục. Bản 5.0 sẽ tạm dừng lịch thật cũ nếu chưa lưu danh tính.
- Mở Facebook trong trình duyệt của trợ lý. Vào **Lịch đăng → Kiểm tra người đăng**, dán đường dẫn trang cá nhân hoặc ID chính xác rồi lưu. Sau khi mở khung soạn và ngay trước khi gửi, trợ lý đối chiếu đường dẫn người đăng với giá trị đã lưu. Tên hiển thị không đủ để xác nhận. Nếu Facebook ẩn liên kết hoặc dùng ID khác tên đường dẫn, trợ lý dừng để bạn kiểm tra. Chế độ thử nháp không bấm Đăng.
- **Lượt đăng cần kiểm tra** hiện ở Lịch đăng nếu bài gửi theo lịch bị ngắt. Xem từng nhóm và kiểm tra kết quả chưa rõ ở Lịch sử. **Gửi nhóm còn thiếu** gửi ngay bản đã lưu tới các nhóm chưa gửi hoặc được bạn xác minh là chưa gửi. Không tự thử lại nhóm đã đăng hoặc chờ duyệt. **Bỏ phần còn lại** kết thúc lượt dở. Bật lại lịch khi đã xử lý xong. Nếu tự đăng từ thư mục bị tắt do lỗi, kiểm tra rồi bật lại riêng.
- Trước khi chạy không giám sát, thử điền nháp và kiểm tra tài khoản, nội dung, ảnh, quyền đăng trong nhóm. Bộ kiểm thử dùng nhóm mô phỏng. Bố cục thật khác mẫu có thể khiến trợ lý dừng.

## Tùy chọn trên máy này

Mở **Lịch đăng → Chạy nền, sao lưu và thông báo Telegram**. Các lựa chọn đều tắt mặc định. Bạn có thể thay đổi rồi bấm **Lưu tùy chọn**.

- **Mở khi đăng nhập Windows** tạo lối tắt VuDatAgent.lnk trong Startup của người dùng hiện tại. Khi di chuyển thư mục, lưu lại để cập nhật đường dẫn. Bỏ chọn và lưu để gỡ. Máy vẫn cần được đăng nhập.
- **Sao lưu** đặt mật khẩu từ 8 ký tự và cất riêng. Mỗi ngày khi phần mềm chạy và không có lượt dở, tạo tệp chuyển máy đã mã hóa trong Downloads/VuDat-Backups. Dùng mục Chuyển máy để khôi phục. Không có ảnh gốc, ảnh nháp chưa hẹn trong trình duyệt, phiên Facebook hay khóa Telegram. Sao lưu không làm tạm dừng lịch và không tự xóa bản cũ.
- **Telegram** dùng một bot riêng tạo qua @BotFather. Mở chat riêng với bot, bấm Start rồi nhập token và ID số của chính bạn trong ứng dụng. Không gửi token cho người khác. Token và mật khẩu bản sao chỉ lưu trên máy với Windows DPAPI. Khi bật, bot gửi thống kê tóm tắt các lượt theo lịch, không kèm ảnh và nội dung bài. Bot nhận /status, /pause và /resume từ đúng tài khoản trong chat riêng. Lệnh cũ hơn 60 giây bị bỏ qua. /resume chỉ bật lại sau /pause của bot, không vượt trạng thái tạm dừng do lỗi. Không dùng chung bot với dịch vụ khác.
- **Thư mục ảnh → Nội dung theo nhóm** cho phép dùng giọng thợ thi công, chủ kho hoặc ngắn gọn. Thêm thông tin chung áp dụng cho mọi bài và các mẫu riêng theo dạng mã | tên hàng | nội dung. Ví dụ dùng mã quatlanh cho file quatlanh-01.jpg. Trong Xem thử, chuyển nhóm để đọc từng bản.
- Nếu đã cài Ollama và mô hình cục bộ, bạn có thể chọn viết lại tự động. Thông số và số liên hệ được đối chiếu sau khi viết. Mô hình có thể thay đổi câu chữ và ý nghĩa giữa các lượt. Hãy thử kỹ trước khi bật. Dùng mẫu mặc định nếu cần câu chữ ổn định.

## Chỉ cần bỏ ảnh vào một thư mục

1. Mở **VuDat-Lich.exe → Mở Facebook**. Đăng nhập đúng nick và kiểm tra danh tính dùng để đăng trong từng nhóm. Trong **Hội nhóm**, lưu các nhóm cho phép bạn đăng bán.
2. Vào **Lịch đăng**, chọn ngày trong tuần, nhập giờ Việt Nam như **08:00, 14:00** và bấm **Lưu giờ**.
3. Vào **Thư mục ảnh → Mở thư mục**. Thư mục mặc định là **Anh-cho-dang** nằm cạnh tệp chạy. Bạn cũng có thể chọn một thư mục riêng trên máy. Chỉ cho ảnh được phép đăng vào đó, tránh dùng thư mục chung với ảnh gia đình, báo giá hay giấy tờ.
4. Chép ảnh vào thư mục, đánh dấu các nhóm nhận bài, kiểm tra số Zalo và bấm **Xem thử**. Xem thử chỉ xử lý trên máy và giữ ảnh trong lượt chờ. Nếu cần, đánh dấu ô giữ máy thức khi cắm điện.
5. Bấm **Bật tự đăng** và xác nhận một lần. Từ giờ, đến mỗi khung giờ trống, trợ lý chọn một ảnh mới, gắn logo Vũ Đạt, soạn một bài rồi tự bấm Đăng lần lượt ở từng nhóm đã chọn. Không hỏi lại từng bài hoặc từng nhóm. Muốn thay nhóm, đổi giờ hoặc đổi thư mục, tắt tự đăng trước.
6. Chọn **Lịch đăng → Chạy nền**. Máy cần thức, có mạng và duy trì đăng nhập Windows cùng Facebook. Nếu khởi động lại máy, mở lại **VuDat-Lich.exe**. Nhấp đúp biểu tượng Vũ Đạt gần đồng hồ Windows để xem **Lịch sử**, mở nội dung theo tên ảnh hoặc tạm dừng lịch.

### Đặt tên ảnh

| Ví dụ | Bài được soạn |
| --- | --- |
| Cua-304.jpg, Cửa inox 304-02.png | Cửa kho lạnh inox 304 |
| Cua-430.jpg | Cửa kho lạnh inox 430 |
| Cua-kho-lanh.jpg | Cửa kho lạnh, không tự đoán mác inox |
| Panel-01.jpg | Panel chưa rõ vật liệu, không ghi EPS |
| Panel-EPS-01.jpg | Panel EPS của xưởng |
| Nep-U.jpg, Thanh-la.png | Nẹp U, V và thanh la |
| Ban-le.jpg, Phu-kien-cua.webp | Phụ kiện cửa kho lạnh |

Mặc định, tool ưu tiên tên file. Ảnh khớp mẫu xưởng được đối chiếu bằng mã nhận dạng. Nếu tên ghi cả 304 và 430 hoặc trái với mẫu đã biết, ảnh đó bị bỏ qua. Tên ảnh mới do bạn đặt là nguồn thông tin chính, hãy kiểm tra đúng mác inox. Chế độ sản phẩm cố định áp dụng cho cả thư mục.

Nếu tên không chỉ rõ sản phẩm và không khớp mẫu, AI trên máy sẽ thử phân loại. Kết quả có thể sai. Ảnh chưa đủ độ tin cậy và file ghi PU hoặc PIR được bỏ qua. Đặt tên chính xác để trợ lý nhận diện. Trợ lý bỏ qua một số ảnh có vẻ là giấy tờ, người hoặc vật ngoài ngành. Không dùng bước này để sàng lọc ảnh riêng tư. Câu chữ được phối từ các mẫu tiếng Việt của xưởng theo loại hàng, có số liên hệ và lời mời báo giá. Mặc định không gọi API trả phí. Chỉ dùng Ollama khi tự bật.

### Chọn ảnh và xử lý sự cố

- JPG, JPEG, PNG hoặc WebP tối đa 24 MB, mỗi chiều từ 90 px. Chỉ đọc file trực tiếp trong thư mục, theo thứ tự thêm vào. Sau khi chép xong, đợi ít nhất 5 giây. Dùng ảnh gốc chưa gắn logo. Ảnh đã xuất từ tool còn dấu nhận dạng và ảnh danh mục có sẵn logo sẽ được giữ nguyên.
- Ảnh gốc không bị sửa hay xóa. Đổi tên hoặc sao chép nguyên file không tạo lượt mới. Ảnh đã chỉnh sửa hay nén lại có thể được xem là ảnh mới. Có thể chuyển ảnh đã dùng sang nơi khác để thư mục gọn hơn.
- Hết ảnh thì bỏ qua. Bài hẹn riêng được ưu tiên nếu trùng phút. Tool bỏ qua giờ đã qua khi mở lại. Nút **Tạm dừng lịch** áp dụng cho cả hai kiểu hẹn.
- Nếu gặp lỗi đăng, tool dừng lượt, tạm dừng lịch và tắt tự đăng từ thư mục. Kiểm tra **Lịch sử** và Facebook trước khi mở lại. Nếu có thể đã bấm Đăng ở bất kỳ nhóm nào, ảnh được giữ trong danh sách đã dùng để tránh gửi trùng. Nhóm còn thiếu cần được kiểm tra riêng.
- Khi **Chuyển máy**, tệp .vudat giữ danh sách nhóm nhận bài, cài đặt và mã nhận dạng ảnh đã dùng. Chép riêng các ảnh gốc cần dùng. Trên máy mới, đăng nhập Facebook, nhập tệp, kiểm tra lịch, bật lại lịch rồi chọn lại thư mục và bật tự đăng. Giữ máy cũ tạm dừng.

## Chọn máy để chạy

Giải nén toàn bộ gói vào một thư mục riêng trên máy Windows x64 có Chrome hoặc Edge và giao diện máy tính. Gói đã kèm Node.js. Dùng máy tại xưởng nếu máy thường bật, có mạng và có người kiểm tra được khi Facebook yêu cầu đăng nhập. Khi cần để máy ở xa, có thể chuyển sang một máy khác hoặc VPS Windows có phiên làm việc đồ họa. Bạn chỉ cần chạy một máy tại một thời điểm.

Mở **VuDat-Lich.exe** để soạn bài, chọn giờ và chạy nền. Mở **VuDat-DienNhap.exe** để thử điền đúng một nhóm và dừng trước khi đăng. Hai chế độ dùng chung hồ sơ nên cần đóng phiên trước khi đổi chế độ. ChatGPT có thể tắt.

## Tự thử một nhóm và dừng trước nút Đăng

1. Nếu đang có cửa sổ trợ lý cũ, hãy xem lại nháp rồi đóng cửa sổ đó. Trong thư mục đã giải nén, mở **VuDat-DienNhap.exe**. Đây là tệp khởi động cho Windows 64 bit, dùng Node.js và Chrome hoặc Edge trên máy. Giữ tệp trong thư mục cùng với app.cjs, ui, lib và node_modules. Bạn có thể đóng ChatGPT.
2. Trợ lý mở trang Facebook trong hồ sơ trình duyệt riêng. Tự đăng nhập, mở trang chính của một nhóm được phép đăng, rồi quay lại tab **Vũ Đạt**. Đừng mở bài lẻ hoặc cửa sổ soạn trước. Nếu có nhiều nhóm đang mở, chọn đúng nhóm. Bấm **Tìm lại** khi cần.
3. Kiểm tra nick, nhóm, nội dung và ảnh, sau đó bấm **Điền nháp**. Ngay bước này ảnh và nội dung có thể được chuyển lên Facebook để tạo nháp. Trợ lý điền trên tab đã chọn và dừng, không bấm **Đăng**. Nếu chỉ thử, đóng bản nháp trên Facebook mà không đăng.
4. Chế độ này không chạy lịch đăng. Các bài đã hẹn trong phiên đầy đủ cần được quản lý riêng. Kết thúc bằng cách đóng tab trợ lý sau khi kiểm tra xong.

## Chế độ đầy đủ

Mở **VuDat-Lich.exe**. Tệp **Mo-tro-ly.cmd** vẫn dùng được nếu bạn chỉ cần chế độ mở cửa sổ. Đừng mở trực tiếp tệp HTML.

## Lần đầu dùng

1. Chọn một sản phẩm, kiểm tra ảnh và số Zalo của xưởng. Số điền sẵn lấy từ trang Vũ Đạt là **0363 003 507**. Ảnh phụ kiện là ảnh minh họa. Bốn mặt hàng còn lại dùng ảnh xưởng.
2. Gõ “Viết bài cửa inox 304 cho thợ”, “Panel EPS cho chủ kho” hoặc “Bài ngắn về nẹp U” rồi bấm **Soạn nhanh**. Trợ lý nhận diện sản phẩm và chọn trong 15 mẫu có sẵn. Có thể sửa nội dung hoặc thay ảnh. Nút **Thử trên máy** kiểm tra bằng một nhóm mô phỏng, không gửi gì lên Facebook.
3. Bấm **Mở Facebook**. Chrome mở bằng hồ sơ riêng cho Vũ Đạt, lần đầu bạn cần đăng nhập trực tiếp trên Facebook. Kiểm tra đã chọn đúng nick và danh tính đăng trong mỗi nhóm. Không gửi mật khẩu, mã đăng nhập hoặc cookie vào chat hay cho công cụ bên ngoài.
4. Trong **Thêm nhóm**, dán đường dẫn trang chính của từng nhóm cho phép bạn đăng bán. Mỗi dòng có thể là một đường dẫn, hoặc tên tự đặt và đường dẫn, ngăn bởi dấu |. Ví dụ “Nhóm thợ quen | https://www.facebook.com/groups/ten-nhom/”. Thay bằng nhóm thật. Dùng đường dẫn sau khi Facebook chuyển trang xong. Không dùng link bài viết hay link chia sẻ rút gọn.
5. Chọn **một nhóm** rồi bấm **Điền thử 1 nhóm**. Thao tác này đưa chữ và ảnh vào khung soạn trên Facebook thật nhưng dừng trước nút Đăng. Kiểm tra tên nhóm, người đăng, số Zalo và ảnh. Đóng hoặc bỏ bản nháp thử nếu muốn chạy một lượt mới. Nếu tự bấm đăng ở bước này, bỏ chọn nhóm đó để tránh đăng lần nữa.
6. Chọn các nhóm phù hợp, bấm **Duyệt và đăng**. Kiểm tra lại toàn bộ danh sách và nội dung, đánh dấu xác nhận rồi bấm nút đăng cho cả lượt. Mỗi nhóm nhận cùng nội dung và ảnh đã duyệt. Trợ lý dùng giao diện web để bấm lần lượt. Giữ ứng dụng mở, không chỉnh nội dung trên các tab đang chạy.
7. Quay về tab Trợ lý để bấm **Dừng chạy** nếu cần. Dừng không thu hồi bài đã gửi. Xem **Lịch sử** để kiểm tra kết quả.

## Đưa ảnh vào và tự gắn logo

Kéo thả ảnh vào trang **Soạn bài**, dán bằng Ctrl + V hoặc bấm **Thêm ảnh**. Mỗi bài thêm được 4 ảnh JPEG, PNG hoặc WebP, mỗi ảnh gốc tối đa 24 MB. Khi thêm ảnh riêng, trợ lý bỏ chọn ảnh mẫu. Bạn có thể chọn lại nếu muốn.

- **Tự gắn logo Vũ Đạt** dùng logo vector của xưởng, chọn chữ trắng hoặc đen và ưu tiên vùng ít chi tiết. Bấm vào ảnh xem trước để phóng to. Chỉnh vị trí, độ rộng và độ đậm nếu logo che sản phẩm.
- Bản sao được xuất ở dạng JPEG, cạnh dài tối đa 3.200 px. Ảnh gốc trên máy giữ nguyên. Bấm **Lưu bản sao** để lấy ảnh trong thư mục **Downloads/VuDat-Photos** dù không đăng Facebook.
- Ảnh trong danh mục và bản xuất có dấu nhận dạng của ứng dụng được giữ nguyên. Ảnh qua Zalo hoặc đã chỉnh bằng phần mềm khác có thể mất dấu này. Nếu ảnh đã có logo, hãy tắt tự gắn logo trước khi dùng.

## Hẹn từng bài soạn sẵn khi đi gặp khách

1. Trong **Lịch đăng**, chọn các thứ bạn muốn chạy. Bạn có thể nhập **08:00, 13:30, 18:00** rồi bấm **Lưu giờ**. Các mốc đều tính theo giờ Việt Nam (UTC+7), kể cả trên máy đặt múi giờ khác.
2. Thử trước bằng **Hẹn thử sau 10 giây** rồi bấm **Chạy nền**. Lượt thử chỉ dùng nhóm mô phỏng. Nhấp đúp biểu tượng Vũ Đạt gần đồng hồ Windows để xem kết quả. Nếu đang xử lý một lượt, hãy mở lại sau khi lượt đó kết thúc.
3. Với bài thật, đăng nhập đúng nick, kiểm tra nhóm cho phép bán hàng. Trong **Soạn bài**, chọn nhóm, bấm **Hẹn giờ**. Mỗi bài được xếp vào giờ trống kế tiếp. Bạn có thể bỏ chọn ô đó rồi chọn ngày giờ riêng. Kiểm tra nội dung, ảnh, nhóm, giờ rồi duyệt từng bài trước khi đi. Khi hết bài, trợ lý không tự đăng lại. Thay đổi khung giờ chỉ ảnh hưởng đến bài mới.
4. Trong **Lịch đăng**, bấm **Chạy nền** để đóng các tab của trợ lý và chuyển sang chạy ẩn. Trợ lý sẽ tự bấm Đăng cho các bài bạn đã hẹn. Không tắt máy, gập nắp laptop hoặc đăng xuất Windows. Có thể chọn **Giữ máy thức khi cắm sạc** khi hẹn bài. Đóng tab trợ lý bằng dấu × khi đang ở chế độ có cửa sổ sẽ thoát ứng dụng. Nếu Windows khởi động lại, cần đăng nhập và mở lại VuDat-Lich.exe.
5. Nút **Tạm dừng lịch** giữ lại các bài chờ. **Hủy lịch** bỏ một lượt chưa chạy. Muốn đổi bài, hủy và tạo lịch mới. Bài đã gửi không thể thu hồi bằng nút dừng. Nếu mở lại sau giờ hẹn hoặc trễ quá 2 phút, trợ lý bỏ qua thay vì đăng bù. Khi gặp lỗi trong lượt đăng thật, trợ lý tạm dừng và giữ các lịch còn chờ để bạn kiểm tra.

## Chuyển máy

1. Trên máy cũ, bấm **Lịch đăng → Chuyển máy**. Đặt mật khẩu riêng cho tệp, tối thiểu 8 ký tự. Bấm **Xuất và tạm dừng lịch**. Kiểm tra đã thấy trạng thái tạm dừng. Mật khẩu không được lưu. Nếu quên, hãy xuất tệp mới từ máy cũ.
2. Chép bộ ứng dụng ZIP và tệp **.vudat** trong Downloads sang máy mới. Tệp được mã hóa, gồm giờ, nhóm, lịch sử, bản nháp, ảnh đã xử lý và bài đã duyệt còn chờ. Không có mật khẩu hay phiên Facebook, ảnh chụp màn hình, mô hình Ollama hoặc toàn bộ thư viện ảnh gốc của xưởng. Tệp chuyển máy tối đa 90 MB. Không chép hồ sơ TrinhDuyet.
3. Giải nén bộ ứng dụng, mở **VuDat-Lich.exe** và đăng nhập lại Facebook. Chọn **Lịch đăng → Chuyển máy**, nhập mật khẩu tệp, chọn tệp rồi bấm **Nhập tệp chuyển máy**. Máy nhận cần không có lịch chờ. Khi nhập, nhóm và lịch sử được gộp, bản nháp và khung giờ cũ ở máy nhận sẽ được thay thế.
4. Kiểm tra lại tài khoản, **Xem nội dung và ảnh** của các bài chờ. Chỉ bấm **Bật lại lịch** trên máy mới rồi bấm **Chạy nền**. Giờ đã qua sẽ bị bỏ qua. Giữ máy cũ tạm dừng hoặc thoát. Hai máy không đồng bộ qua mạng. Nếu bật cả hai, bài có thể bị đăng hai lần.

## Đọc màn hình và xử lý cảnh báo

Trợ lý dùng Tesseract để đọc chữ tiếng Việt và tiếng Anh trong ảnh chụp tab nhóm do chính trợ lý mở. Khi nút tạo bài thiếu nhãn, trợ lý có thể tìm bằng hình ảnh. Cảnh báo giới hạn, xác minh hay dấu hiệu nhóm cấm bán có thể khiến lượt chạy dừng. Nhận dạng có thể đọc nhầm hoặc bỏ sót, bạn vẫn cần kiểm tra quy định nhóm. Ảnh chụp màn hình chỉ xử lý trong bộ nhớ trên máy. Trợ lý giới hạn thao tác trong luồng đăng bài, không điều khiển các ứng dụng khác.

- **Chờ duyệt** nghĩa là bài đang chờ quản trị viên. Đừng đăng lại.
- **Cần kiểm tra** nghĩa là có thể bài đã gửi. Tự kiểm tra bài đã đăng và bài chờ duyệt trước khi chọn **Xác minh kết quả**. Nếu không chắc, giữ nguyên. Ứng dụng sẽ không tự thử lại.
- **Đã dừng** nghĩa là chưa tới bước bấm Đăng. Kiểm tra thông báo trong tab đang mở. Có thể do thiếu quyền đăng, sai nhóm, yêu cầu xác minh, ảnh chưa tải xong hoặc Facebook thay đổi giao diện.
- Trợ lý chặn nội dung giống nhau đã gửi vào cùng đường dẫn nhóm trong lịch sử của ứng dụng. Công cụ không thấy bài bạn gửi thủ công, lịch sử đã xóa hoặc các đường dẫn khác nhau trỏ tới cùng nhóm.
- Công cụ này tự động thao tác trên giao diện Facebook bằng Chrome hoặc Edge. Meta có thể thay đổi giao diện, giới hạn tự động hóa hoặc hạn chế tài khoản. Chỉ dùng ở nơi được phép và tuân thủ nội quy. Ứng dụng không tự đọc nội quy, không vượt bước xác minh, không đảm bảo bài được duyệt. Thông báo tiếng Việt và tiếng Anh được hỗ trợ ở mức thử nghiệm.
- Nếu Facebook thay đổi giao diện, vẫn có thể dùng **Sao chép** và chọn ảnh từ thư mục **ui/img**.

## Chi phí và dữ liệu

- Không cần thuê máy chủ hoặc mua khóa API. Máy tính và kết nối Internet của bạn được dùng khi làm việc trên Facebook.
- **AI trên máy** là chức năng viết lại tùy chọn. Nếu muốn, mở **Them-AI-tuy-chon.cmd**. Tệp hướng dẫn cài [Ollama cho Windows](https://ollama.com/download/windows) và hỏi trước khi tải [Qwen3 1.7B, khoảng 1,4 GB](https://ollama.com/library/qwen3:1.7b). Chỉ cần tải mô hình một lần. Sau khi Ollama chạy, chọn mô hình trong **AI trên máy**. Không cần thực hiện bước này nếu dùng Soạn nhanh. Luôn kiểm tra các thông tin do AI viết.
- Bản nháp chữ, các nhóm đã lưu và lịch sử nằm trong **%LOCALAPPDATA%\VuDatAgent\data.json**. Ảnh nháp được lưu trong hồ sơ trình duyệt riêng. Bấm dấu × trên từng ảnh để bỏ khỏi nháp. Ảnh và bài đã duyệt cho lịch chờ được lưu riêng trong thư mục **Lich** đến khi chạy hoặc hủy. Chọn lại nhóm khi mở lại ứng dụng. Thư mục **TrinhDuyet** chứa hồ sơ Chrome có phiên đăng nhập, không chia sẻ hoặc đưa vào tệp ZIP. Đăng xuất trên Facebook khi muốn kết thúc phiên.
- Để kiểm tra mã nguồn, mở PowerShell trong thư mục ứng dụng và chạy `node --test test/*.test.cjs`. Các bài kiểm thử dùng dữ liệu tạm và chặn yêu cầu tới Facebook thật.
