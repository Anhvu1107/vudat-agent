# Trợ lý đăng bài Vũ Đạt 5.0

## Điện thoại → Telegram → Vũ Đạt

**Chuẩn bị** một máy Windows chạy Vũ Đạt, Chrome hoặc Edge đã đăng nhập Facebook trong ứng dụng, Telegram trên điện thoại và vài ảnh sản phẩm. Máy cần có mạng và không ngủ khi nhận ảnh hoặc chạy lịch. Bạn không cần thiết lập OneDrive, máy chủ web hay mở cổng mạng cho bot.

1. Dùng [@BotFather](https://t.me/BotFather) trên Telegram, gửi `/newbot` rồi làm theo hướng dẫn để tạo một bot riêng. Mở cuộc trò chuyện với bot vừa tạo và bấm Start. Giữ kín token. Không gửi token qua tin nhắn, không chụp màn hình có token.
2. Đóng phiên Vũ Đạt cũ sau khi xem xong bản nháp, rồi mở **Ghep-Telegram.cmd**. Nếu đang ở bản đầy đủ, vào **Lịch đăng → Telegram, chạy nền, sao lưu và VPS**. Nếu token từng xuất hiện trong chat, dùng `/revoke` trong @BotFather, chọn bot và chỉ dùng token mới. Dán token vào ứng dụng trên máy của bạn. Bấm **Tạo mã ghép**. Gửi đúng dòng `/ghep …` tới bot vừa tạo trong 5 phút rồi bấm **Đã gửi mã · Nhận ID**. Chỉ ghép trong chat riêng, không dùng bot chung với dịch vụ khác.
3. Chọn **Nhận ảnh từ chat riêng vào thư mục chờ đăng**, kiểm tra ID và đường dẫn, sau đó bấm **Lưu tùy chọn**. Gửi `/help` để kiểm tra. Khi đã ghép, xem giờ kiểm tra tin nhắn và giờ trả lời ngay trong mục Telegram. Chỉ dùng **Ghép lại** khi cần đổi tài khoản. Tạo mã mới không làm gián đoạn cuộc trò chuyện đã ghép. Khi lịch thư mục tắt, bot nhận ảnh vào **Anh-cho-dang** của bản đang chạy. Khi đã bật lịch thư mục, bot dùng đường dẫn trong lịch đó.
4. Gửi thẳng ảnh hoặc album trong chat riêng. Với ảnh lẻ chưa có tên, bot gợi ý loại sản phẩm để bạn chọn trong 5 phút. Bạn vẫn có thể chọn trước sản phẩm ở **Gửi ảnh**. Chưa rõ mác inox thì chọn **Cửa chưa rõ mác**. Hỗ trợ JPG, PNG và WebP tối đa 20 MB mỗi ảnh. Không chuyển tiếp tin từ chat khác.
5. Khi bot báo đã nhận, chờ khoảng 5 giây rồi chọn **Ảnh chờ → Xem ảnh có logo và nội dung**. Bot xem thử ảnh phù hợp với lịch hiện tại. Nếu lịch thư mục đã bật, ảnh mới có thể được đăng ở lượt kế tiếp.

### Gửi nhiều ảnh một lần

1. Đính kèm nhiều ảnh, chọn gửi thành album. Có thể gửi lẫn cửa, panel, nẹp và phụ kiện. Không cần đặt tên. Bot không dùng chú thích chung của album để gắn nhãn cho tất cả ảnh.
2. Đối chiếu các số trên bảng ảnh với nút cùng số. Chạm số để đổi loại hoặc bỏ một ảnh. Ảnh chưa rõ có dấu ❓. Nếu chúng cùng loại, bấm **Chọn chung**. Khi nhiều ảnh cửa cùng mác, bấm **Đặt mác** để chọn một lần cho các ảnh cửa chưa rõ mác.
3. Bấm **Nhận** trong 15 phút để đưa các ảnh đã chọn vào hàng chờ. Kiểm tra số ảnh trên nút. Bot bỏ qua ảnh chưa xác định, ảnh trùng nội dung tệp và ảnh không đọc được. **Hủy cả lô** giữ nguyên kho ảnh. Bảng chờ duyệt hết hiệu lực khi bot khởi động lại.

AI nhận diện trên máy bằng CLIP. Bot xem cả khung hình và phần giữa ảnh, rồi đối chiếu với ảnh đã phân loại trong thư mục chờ đăng. Ảnh được duyệt sẽ trở thành ví dụ cho lần sau. Ẩn ảnh hoặc chuyển tệp ra khỏi kho để ngừng dùng làm mẫu. Mỗi đợt xử lý tối đa 32 ảnh mẫu mới chưa có dữ liệu so sánh.

**🚚 Xuất hàng** là nhãn riêng cho ảnh đang xếp hàng hoặc có hàng trên xe. Ví dụ, một ảnh có thể vừa là **Panel** vừa có dấu **🚚**. Bot dùng nhãn này khi viết bài mới. Ảnh cũ có thể dùng lại nên bài chỉ mô tả lúc xuất hàng, tránh tự thêm ngày giao, địa chỉ hoặc tên khách.

- Trong album, chạm số ảnh rồi chọn **🚚 Đánh dấu xuất hàng** hoặc **Bỏ dấu 🚚 Xuất hàng**. Khi gửi một ảnh chưa đặt tên, bạn có thể sửa dấu xe trước khi bấm **Nhận**.
- Với ảnh đã lưu, vào **Ảnh chờ → Xem ảnh** rồi chạm nút 🚚. Bot dùng nhãn đã sửa cho lần học và soạn bài sau. Ảnh gốc, trạng thái ẩn và bài đã hẹn riêng vẫn giữ nguyên.
- Khi gửi một ảnh đã chọn mặt hàng, có thể ghi thêm **xuất hàng** hoặc **ảnh thường** trong chú thích. Nếu thả tệp từ máy, đặt tên như `Panel-Xuat-hang.jpg` để ghi rõ bối cảnh.
- Khi chuyển máy, chép cả thư mục ảnh, gồm tệp `.vudat-scenes.json`. Tệp này lưu nhãn và đặc trưng ảnh của riêng xưởng. Khi dùng Gemini, bot chỉ thêm thông tin bối cảnh vào yêu cầu viết bài. Ảnh và tệp mẫu được xử lý tại máy.

**Quy ước màu cửa của xưởng Vũ Đạt** áp dụng khi nhận ảnh lẻ và album trên Telegram. Sau khi xác định sản phẩm là cửa kho lạnh, bot gợi ý **304 cho cửa xanh dương** và **430 cho cửa trắng**. Tên tệp hoặc lựa chọn đã ghi rõ mác được ưu tiên. Màu không xác minh được thành phần inox. Nếu cửa bị che, ảnh lẫn màu hoặc phản sáng, hãy kiểm tra nhãn trước khi nhận. Bạn có thể sửa thành **Cửa chưa rõ mác** để viết bài chung.

Bot không áp dụng quy ước màu cửa cho panel, nẹp hoặc phụ kiện. Nút **Nhận** chỉ thêm ảnh vào kho. Việc đăng theo lịch vẫn phụ thuộc vào lịch đã bật và nơi đăng đã chọn.

### Thao tác nhanh

| Bạn muốn làm gì? | Chạm trên Telegram |
| --- | --- |
| Hẹn lại nơi vừa dùng | **Ảnh chờ → ⚡ 5 phút** cạnh ảnh → kiểm tra ảnh, lời chào bán, nơi, giờ → **Xác nhận hẹn** |
| Hẹn nhóm khác | **Ảnh chờ → Hẹn** cạnh ảnh → **⚡ 5 phút** cạnh tên nhóm → **Xác nhận hẹn** |
| Hẹn nhiều nơi | Bấm **Hẹn**, tích tên các nơi, chọn **Hẹn 5 phút**, **Hẹn 15 phút** hoặc **Tiếp · Chọn giờ**, xem từng bài rồi xác nhận |
| Dùng mẫu khi chưa có lịch | **Lịch đăng → ⚡ Mẫu 5 giờ → chọn nơi → Xem trước khi bật → Bật tự đăng** |
| Sửa lịch đã lưu | **Lịch đăng → ⚡ Sửa lịch nhanh**. Chạm giờ để chọn hàng hoặc bấm **Tùy chỉnh** để mở toàn bộ cài đặt. Xem lại rồi lưu |

Nút ⚡ dưới tin nhận ảnh và trong **Ảnh chờ** dùng lại trọn bộ nơi của lần hẹn gần nhất còn hợp lệ. Kiểm tra tên nhóm ở bản xem trước. Giờ hẹn tính từ lúc bấm ⚡. Nếu phút đó đã có lịch, bot mở bảng chọn giờ khác. Trước khi xác nhận, bạn vẫn có thể viết lại, đổi giờ, đổi nơi hoặc bỏ soạn.

Mẫu 5 giờ dùng cửa inox 430 lúc 08:00 và 19:00, panel lúc 10:00, nẹp lúc 13:00 và phụ kiện lúc 15:00. Bấm **Lưu, chưa bật** để lưu nháp. Khi đã có lịch riêng, **Sửa lịch nhanh** mở lại cấu hình đã lưu.

### Bàn phím Telegram

Sau khi ghép, bot gửi bàn phím vào chat riêng. Nếu bàn phím bị ẩn, chạm **Menu → Mở lại bàn phím 6 nút**. Bạn cũng có thể gửi từ `menu`.

| Nút | Thao tác |
| --- | --- |
| 📷 Gửi ảnh | Chọn loại cửa, panel, nẹp hoặc phụ kiện. Đổi loại hoặc hủy trước khi gửi ảnh. |
| 🗂 Ảnh chờ | Xem tối đa 5 ảnh tiếp theo, làm mới danh sách hoặc xem thử bài có logo. |
| 📅 Lịch đăng | Hẹn một bài hoặc đặt lịch lặp, đổi giờ và nơi đăng, hủy hẹn, tạm dừng hoặc tiếp tục. |
| 📍 Nơi đăng | Tìm nhóm Facebook đã tham gia, lưu nhóm yêu thích, chọn ảnh và hẹn giờ. |
| 📊 Kết quả | Lọc báo cáo theo hôm nay, đã đăng, chờ duyệt hoặc cần kiểm tra. Mở bài có đường dẫn đã xác minh. |
| 💡 Hướng dẫn | Xem cách gửi ảnh, trạng thái máy và giờ phản hồi. |

### Lịch hằng ngày trên Telegram

Vào **📅 Lịch đăng → 🔁 Lịch hằng ngày**. Mẫu ban đầu gồm 08:00, 10:00, 13:00, 15:00 và 19:00 theo giờ Việt Nam. Chỉ mở menu hoặc sửa các nút chưa làm thay đổi lịch đang chạy.

1. Chọn **📍 Chọn nơi chung**, tích trang cá nhân hoặc các nhóm cho phép bán hàng, rồi bấm **Dùng … nơi**. Nếu chọn nhiều nơi, có thể chuyển sang **luân phiên 1 nơi** theo thứ tự đã tích. Lượt không có ảnh sẽ giữ nguyên thứ tự.
2. Muốn một giờ dùng danh sách riêng, bấm **📍** cạnh giờ đó. Khi cần, bấm **Bỏ chọn hết**, tích nơi mới rồi bấm **Dùng … nơi**. Chọn **Dùng nơi chung** để xóa lựa chọn riêng. Ví dụ, 08:00 chỉ đăng trang cá nhân, 10:00 đăng hai nhóm và các giờ còn lại dùng nơi chung.
3. Bấm **🌅 Chỉ 08:00** để đăng mỗi sáng, kể cả cuối tuần. **Mẫu 5 giờ** đưa các ngày và giờ về mẫu ban đầu. Hai nút này giữ nơi riêng của các giờ còn lại. **🕒** để sửa hoặc bỏ từng giờ. **Thêm giờ** tạo một mốc mới. **Chọn thứ** cho phép chọn từng ngày, cả tuần hoặc thứ Hai đến thứ Sáu.
4. Vào **🔄 Xoay sản phẩm**. Chạm theo thứ tự muốn đăng hoặc bấm **Chọn tất cả**. Dùng **Chọn từng loại** nếu muốn xếp riêng cửa 304, panel EPS, nẹp U, cửa 430, bản lề… Bấm **Dùng thứ tự này** để về lịch. Số bên cạnh mỗi lựa chọn ước tính theo tên ảnh, gồm cả ảnh cũ nếu cho phép dùng lại.
5. Để đăng từ kho ảnh sẵn có, giữ dấu ✅ ở **Dùng lại ảnh cũ khi hết ảnh mới**. Lịch mới tạo từ đầu chọn sẵn mục này. Lịch đã lưu từ phiên bản trước vẫn chỉ dùng ảnh mới đến khi bạn bật tùy chọn và lưu lại.
6. Nếu lịch đang tắt, **Lưu, chưa bật** giữ cấu hình để sửa tiếp. **Xem trước khi bật → Bật tự đăng** mới cho phép đăng lặp. Nếu đang bật, dùng **Xem lại thay đổi → Lưu thay đổi**. Bấm xác nhận trong 2 phút. **Tắt lịch lặp** giữ lại bài hẹn riêng. **Tạm dừng lịch** ở màn hình ngoài áp dụng cho cả hai loại lịch.

**Ví dụ mỗi sáng một mặt hàng**. Gửi một ảnh cửa, một ảnh panel và một ảnh bản lề qua **📷 Gửi ảnh**, rồi chọn vòng **Cửa kho lạnh → Panel → Phụ kiện cửa**. Ba sáng đầu đăng lần lượt ba ảnh. Nếu không có ảnh mới, sáng thứ tư dùng lại ảnh cửa với lời chào bán mới. Có nhiều ảnh cửa thì ưu tiên ảnh cửa lâu chưa đăng nhất. Khi có ảnh mới đúng danh sách, bot ưu tiên ảnh mới trước. Ảnh chưa rõ mác không thay cho ảnh 304 hoặc 430 khi chọn từng loại.

Giữ file gốc trong thư mục đang dùng. Để ngừng xoay một ảnh, chuyển file đó ra ngoài. Bot kiểm tra lịch sử của ảnh và bỏ qua ảnh đã hẹn riêng hoặc có lượt gửi chưa rõ kết quả. Nếu chưa viết được lời mới, bot thử ảnh khác rồi bỏ qua khung giờ nếu cần. Để xem trước khi hết ảnh mới, bấm **🗂 Ảnh chờ → ♻️ Xem ảnh cũ với bài mới**.

Chọn ít nhất hai mục để hiện **Không lặp hai lượt liền**. Bật nút này nếu muốn bỏ qua khung giờ khi chỉ còn ảnh của mặt hàng vừa đăng. Khi xoay theo nhóm hàng, cửa 304 và 430 cùng tính là cửa. Khi chọn từng loại, chúng là hai lựa chọn riêng.

**🗂 Ảnh chờ → Xem ảnh có logo và nội dung** cho xem thử mà không mất lượt. Thứ trong tuần và giờ chỉ quyết định lúc chạy. Tool không gán một ảnh cố định cho sáng thứ Hai. Khi giữ nguyên thứ tự sản phẩm, việc đổi giờ, đổi nơi đăng hoặc khởi động lại máy vẫn giữ lượt. Đổi thứ tự sẽ bắt đầu từ đầu danh sách mới. **Tắt xoay** đưa lịch về cách chọn ảnh theo thứ tự nhận.

Mỗi khung dùng một ảnh, kể cả khi gửi tới nhiều nơi. Trợ lý nhận diện sản phẩm, chèn logo, soạn bài rồi gửi lần lượt. Nếu trùng phút thì ưu tiên bài hẹn riêng. Thiếu ảnh phù hợp thì bỏ qua khung đó. Máy chạy bot cần thức, có mạng và còn đăng nhập Facebook.

### Chọn sản phẩm cho từng khung giờ

Vào **📅 Lịch đăng → 🔁 Lịch hằng ngày → 🛍 Sản phẩm theo giờ**. Chạm một giờ, chọn mặt hàng rồi tiếp tục với giờ khác. Bấm **Chọn từng loại ›** nếu cần chọn riêng nẹp U, nẹp V hoặc một loại phụ kiện.

| Giờ Việt Nam | Cách đặt trên Telegram |
| --- | --- |
| 08:00 và 19:00 | Đặt **2 tồn / 3 khác** trong **Ưu tiên hàng tồn**, rồi tích hai giờ này trong **🕘 Chọn giờ hàng tồn** |
| 10:00 | Chọn **Panel** |
| 13:00 | Chọn **Nẹp & thanh la** |
| 15:00 | Chọn **Phụ kiện cửa** |

Giờ hàng tồn được giữ riêng. Ví dụ vào 13:00, bot chọn ảnh theo thứ tự sau.

1. Tìm ảnh nẹp mới.
2. Nếu hết ảnh mới và đã bật **Dùng lại ảnh cũ khi hết ảnh mới**, chọn ảnh nẹp lâu chưa đăng nhất còn trong thư mục rồi viết lời chào bán mới. Ảnh nẹp cũ được ưu tiên cả khi có ảnh mới của mặt hàng khác.
3. Nếu không có ảnh nẹp dùng được, tự chọn mặt hàng khác theo lịch sử. Nếu đã cài **Xoay sản phẩm**, bot chỉ chọn hàng thay thế trong danh sách đó. Bot viết bài theo mặt hàng thực tế và báo trên Telegram, ví dụ **13:00 · Nẹp & thanh la → chọn Bản lề thay cho lượt này**.

Đổi mặt hàng chỉ áp dụng cho lượt hiện tại. Nơi đăng vẫn giữ nguyên, 15:00 vẫn ưu tiên phụ kiện và 13:00 ngày sau lại tìm nẹp. Bot vẫn tôn trọng giờ hàng tồn, chống lặp, ảnh ẩn, ảnh tạm bỏ qua và ảnh đã hẹn riêng. Nếu cả mặt hàng đã chọn lẫn hàng thay thế đều không có ảnh và lời chào bán phù hợp, bot báo và bỏ qua lượt đó.

Bạn có thể đặt xen kẽ các cách chọn trong cùng ngày.

- **🎲 Ngẫu nhiên** bốc một loại có ảnh dùng được. Mỗi loại có cơ hội như nhau dù số ảnh khác nhau. Nếu kho ảnh, lịch và điều kiện chọn giữ nguyên, xem trước cùng một lượt cho cùng kết quả.
- **💡 Tự chọn theo lịch sử** ưu tiên loại chưa đăng, tiếp đến là loại lâu nhất chưa đăng. Bot tính cả bài chờ duyệt trong lịch sử của tool. Đây là cách luân phiên theo lịch sử, không dự đoán doanh số.
- **🔄 Theo vòng chung** bỏ lựa chọn riêng của giờ đó và trở về cách xoay sản phẩm đã cài.

Ngẫu nhiên và Tự chọn dùng danh sách trong **🔄 Xoay sản phẩm**. Khi chưa chọn danh sách, bot xét các nhóm hàng có ảnh phù hợp. Nút **mọi giờ thường** thay các lựa chọn riêng cho tất cả giờ ngoài giờ hàng tồn.

Bấm **‹ Về lịch → Lưu, chưa bật → Xác nhận lưu, chưa bật** để giữ cấu hình mà chưa chạy. Khi đã sẵn sàng, chọn nơi đăng rồi bấm **Xem trước khi bật → Bật tự đăng**. Với lịch đang chạy, bấm **Xem lại thay đổi → Lưu thay đổi**.

### Đổi ý về ảnh hoặc ưu tiên hàng tồn

Trong **🗂 Ảnh chờ**, bấm **Xem ảnh** hoặc mở bài dự kiến. Các nút dưới ảnh áp dụng ngay cho lịch tự động và giữ nguyên các bài hẹn riêng.

- **⏭ Bỏ qua 1 lượt** loại ảnh khỏi khung tự động kế tiếp. Nếu không có ảnh khác phù hợp, tool bỏ qua khung đó. Sau đó ảnh lại có thể được chọn. Xem thử và khung trùng lịch hẹn riêng không làm mất lượt bỏ qua.
- **🙈 Ẩn khỏi tự đăng** loại ảnh cho tới khi mở lại ảnh và bấm **Bỏ ẩn**. Ảnh gốc còn nguyên trong thư mục. Nếu nút đã hết hạn, mở lại ảnh từ danh sách.
- Muốn chọn chính xác ảnh thay thế, dùng **Hẹn** cạnh ảnh đó. Bài hẹn riêng cùng phút được ưu tiên.

Trong **📅 Lịch đăng → 🔁 Lịch hằng ngày**, chọn giờ và nơi đăng. Vào **🔄 Xoay sản phẩm** để chọn các sản phẩm khác, chẳng hạn Panel rồi Nẹp & thanh la. Bấm **📦 Ưu tiên hàng tồn → chọn mặt hàng → chọn tỷ lệ**. Nếu đã có mặt hàng ưu tiên, bấm **⚖️ Đổi tỷ lệ** ngay trên lịch. Xem lại giờ rồi lưu. Lịch đang tắt có thể dùng **Lưu, chưa bật**.

Số đầu là số khung dành cho hàng tồn, số sau dành cho các sản phẩm khác. Bạn có thể chọn chính xác giờ đăng hàng tồn hoặc để bot chia đều.

**Tự chọn giờ hàng tồn** trong Telegram

1. Chọn **2 tồn / 3 khác** rồi bấm **🕘 Chọn giờ hàng tồn** trên màn hình lịch hằng ngày. Nếu đã lưu tỷ lệ, vào thẳng nút chọn giờ.
2. Chạm **08:00** và **19:00** rồi bấm **✅ Dùng 2 giờ này**. Khi sửa giờ đã chọn, chạm lại để bỏ một giờ hoặc bấm **Chọn lại từ đầu**. Bot chỉ hiện nút dùng giờ khi đã chọn đủ số khung theo tỷ lệ.
3. Xem lại rồi lưu. Với mẫu 5 giờ, các khung 10:00, 13:00 và 15:00 sẽ dành cho sản phẩm khác. Nơi đăng từng khung giữ nguyên. Chọn **Lưu, chưa bật** nếu chỉ muốn lưu nháp.

Các giờ đã chọn lặp lại vào mỗi ngày trong lịch. Khi đổi giờ 08:00 thành 07:30, ưu tiên hàng tồn cũng chuyển sang 07:30. Nếu xóa giờ hoặc thay số khung khiến lựa chọn không còn đủ, bot sẽ yêu cầu chỉnh lại trước khi lưu. Đổi tỷ lệ sang số lượt khác sẽ trở về chia đều để bạn chọn giờ mới.

Muốn bot tự xếp lại, bấm **Chọn giờ hàng tồn → Tự chia đều** rồi lưu. Bảng bên dưới minh họa cách chia đều cho **🕗 Mẫu 5 giờ** theo giờ Việt Nam.

| Tỷ lệ | Giờ ưu tiên hàng tồn | Giờ dành cho sản phẩm khác |
| --- | --- | --- |
| 0 tồn / 5 khác | Không có | Cả 5 khung |
| 1 tồn / 4 khác | 13:00 | 08:00, 10:00, 15:00, 19:00 |
| 2 tồn / 3 khác | 10:00, 15:00 | 08:00, 13:00, 19:00 |
| 3 tồn / 2 khác | 08:00, 13:00, 19:00 | 10:00, 15:00 |
| 4 tồn / 1 khác | 08:00, 10:00, 15:00, 19:00 | 13:00 |
| 5 tồn / 0 khác | Cả 5 khung | Không có |

Một giờ gửi nhiều nhóm chỉ tính một khung. Khi lưu giữa ngày, chỉ các khung chưa chạy thay đổi. Nếu đổi số khung, bot làm tròn theo tỷ lệ cũ và giữ ít nhất một khung mỗi loại khi lịch có từ hai giờ và đã chọn cả hai loại. Kiểm tra lịch xem trước khi lưu.

Thiếu ảnh sản phẩm khác thì bỏ qua khung đó. Thiếu ảnh hàng tồn thì dùng vòng thường nếu có, trừ khi chọn chỉ hàng tồn. Chống lặp, ảnh bị ẩn và lịch hẹn riêng có thể làm số bài thực tế ít hơn dự kiến. Khi chọn theo nhóm hàng, các loại cửa cùng tính là cửa. Muốn xen cửa 304 với cửa 430 thì chọn từng loại cụ thể.

Các nút **1 lượt**, **3 lượt**… giới hạn tổng số lần ưu tiên thành công qua nhiều ngày. Bấm **Đổi tỷ lệ** để chỉnh cách chia khung mà vẫn giữ số lượt còn lại. **Dừng ưu tiên** rồi lưu để trở về vòng thường. Tool không tự đặt mức giảm giá hay thêm lời quảng cáo xả kho.

### Chọn nhóm ngay trên điện thoại

Mở **📍 Nơi đăng → ❄️ Chọn nhóm Facebook** trong chat riêng. Tích nhóm trên từng trang, bấm **Đã chọn** để rà lại, rồi bấm **Chọn ảnh để hẹn**. Chọn ảnh, giờ Việt Nam và **Xác nhận hẹn**. Bạn có thể tắt điện thoại sau khi bot báo **Đã hẹn**.

- **Lĩnh vực** tách nhóm kho lạnh và vật tư, thiết bị và thi công, khách dùng kho lạnh. **Khu vực** lọc theo địa danh trong tên. **Tìm** nhận từ khóa trong 2 phút, có thể gõ không dấu. Đổi trang và lọc không bỏ những nhóm đã tích.
- **⋯** mở tùy chọn yêu thích, lưu hoặc bỏ nhóm đã lưu. Bỏ khỏi danh sách không rời nhóm Facebook. Nếu nhóm vẫn khớp tiêu chí, nhóm đó vẫn có thể xuất hiện ở danh sách tự tìm. Muốn thêm nhóm khác, bấm **Thêm link**, gửi một dòng **Tên chính xác trên Facebook | link nhóm** rồi xác nhận.
- Trợ lý dùng trình duyệt của Vũ Đạt để kiểm tra tài khoản và đọc danh sách đã tham gia. Máy lưu riêng các nhóm khớp theo tên, không tự chọn hộ. Khi bot đang chạy, danh sách được cập nhật mỗi ngày, hoặc sau một giờ nếu lần trước chưa đủ. Dùng **Cập nhật nhóm** để quét lại ngay. Nếu không tải được, kiểm tra đăng nhập Facebook trên máy.
- Tên nhóm chỉ là gợi ý. Kiểm tra nội quy và chỉ chọn nơi cho đăng bán. Khi bạn xác nhận lịch, nhóm mới được chọn sẽ được lưu kèm lịch. Đến giờ, trợ lý kiểm tra tài khoản, tên nhóm, tư cách thành viên và các dấu hiệu hạn chế mà Facebook hiển thị. Nếu không xác minh được, kiểm tra thông báo kết quả trước khi thử lại.

### Hẹn một bài ngay trong Telegram

1. Vào **Lịch đăng → Hẹn bài mới**. Bấm **Hẹn** cạnh ảnh muốn dùng. Có thể bắt đầu ngay dưới ảnh vừa gửi hoặc ở mục **Ảnh chờ**.
2. Tích từng nhóm đã lưu, nhóm Facebook đã tìm được hoặc trang cá nhân. Bấm lại một nơi để bỏ chọn. Kiểm tra tên, đường dẫn và số nơi đã chọn rồi bấm **Tiếp · Chọn giờ**.
3. Chọn giờ nhanh hoặc chọn ngày, giờ và phút theo giờ Việt Nam. Mốc giờ hiển thị là giờ sẽ được lưu. Nếu có lịch tuần, bot cũng gợi ý các khung giờ trống.
4. Kiểm tra ảnh có logo và nội dung của từng nơi. Muốn đổi lời cho tất cả nơi đăng, bấm **✍️ Viết bài khác**. Ảnh, giờ và nơi đăng được giữ nguyên. Chỉ nút xác nhận dưới bản mới nhất còn hiệu lực. Bạn cũng có thể đổi giờ, đổi nơi hoặc bỏ soạn. Bấm **Xác nhận hẹn** một lần cho cả lượt. Bot báo **Đã hẹn** khi lịch được lưu trên máy. Bài cá nhân dùng đối tượng xem đang đặt trên Facebook.
5. Xem lại trong **Lịch đăng**. Để hủy một bài hẹn từ Telegram, chọn **Hủy** đúng giờ và xác nhận trước khi tới giờ. Khi lịch thư mục đang bật, ảnh chưa dùng sẽ trở lại hàng chờ sau khi hủy.

Nút xác nhận có hiệu lực tối đa 5 phút và hết hạn khi tới giờ hẹn. Đổi ảnh, đổi tài khoản hoặc sửa danh sách nơi đăng trước khi xác nhận thì cần chọn lại. Sau khi lưu, ảnh và từng nội dung đã duyệt được giữ cùng lịch. Ảnh đang có lịch riêng sẽ được bỏ qua khi chọn ảnh tự động từ thư mục. Hẹn lại ảnh cũ là tạo bài mới có xác nhận riêng.

Máy chạy Vũ Đạt cần thức, có mạng và đã đăng nhập Facebook đúng tài khoản. **Lịch đăng → Chạy nền** trên máy giúp giữ bot hoạt động khi bạn đi vắng. Máy sẽ yêu cầu Windows giữ thức trong lúc chờ lịch Telegram khi cắm điện. Đừng tắt máy hoặc cho máy ngủ. Nút **Tiếp tục** chỉ hiện khi bạn đã tạm dừng từ Telegram. Nếu lịch bị dừng do lỗi, kiểm tra **Lịch sử** trên máy.

### Xem lại ảnh trên Telegram

Ngay sau khi bot nhận ảnh, bấm **Xem ảnh gốc** hoặc **Xem ảnh có logo**. Vào **Ảnh chờ** để chọn từng ảnh trong thư mục, gồm cả ảnh đã dùng. Chạm ảnh trong chat để phóng to, chọn **Ảnh trước** hoặc **Ảnh sau** để chuyển ảnh. Ảnh đã có logo được giữ nguyên. Bản xem trong chat có thể được thu nhỏ, tệp gốc vẫn ở trên máy.

Xem lại ảnh không xếp lịch và không đưa ảnh đã dùng vào hàng chờ. Bot chỉ mở ảnh còn trong thư mục đang dùng. Nếu tệp đã đổi, hãy làm mới danh sách. **Xem ảnh có logo và nội dung** dùng cho bài tiếp theo đang chờ.

### Viết bài với Gemini

1. Tạo khóa tại [Google AI Studio](https://aistudio.google.com/apikey). Nếu muốn dùng hạn mức miễn phí, kiểm tra dự án được chọn và trạng thái thanh toán trên Google trước khi tạo khóa.
2. Mở **VuDat-Lich.exe**. Chọn **Gemini** cạnh mục **Sản phẩm của xưởng**, dán khóa, chọn mặt hàng và bấm **Lưu và viết thử**. Chỉ dán khóa vào ứng dụng. Nút **Chỉ lưu** chưa kiểm tra kết nối.
3. Bấm **Viết bài khác** để đọc bản tiếp theo. Bài viết thử chỉ xuất hiện trong cửa sổ này. Khi sản phẩm khớp với ô soạn, bạn có thể chọn **Dùng bản này trong ô soạn**. Kiểm tra nội dung trước khi duyệt.
4. Để dùng cho bài mới từ Telegram và thư mục, đánh dấu **Dùng Gemini cho Telegram và thư mục ảnh** rồi lưu. Mẫu sản phẩm riêng và lựa chọn Ollama của bạn được ưu tiên. Lịch đã xác nhận vẫn giữ nguyên chữ và ảnh. Đổi lời khi hẹn trên Telegram bằng nút **Viết bài khác**. Ngay phía trên bài xem trước có ghi nguồn bài viết.
5. Muốn dừng dùng Gemini tự động, bỏ chọn rồi bấm **Chỉ lưu**. **Quên tất cả khóa** gỡ bộ khóa và các mẫu Gemini đã lưu trên máy. Để hủy khóa ở Google, vào Google AI Studio.

Ứng dụng dùng [Gemini 3.1 Flash-Lite](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite#pricing). Mỗi lần soạn xin năm bản trong một yêu cầu, kể cả khi chọn nhiều nhóm. Tool lưu những bản qua kiểm tra và chỉ gọi thêm khi cần. Ứng dụng không đặt trần số lượt mỗi ngày. Nếu bật thanh toán, Google có thể tính phí theo lượng sử dụng.

Bộ đếm trên máy bao gồm cả lần thử và yêu cầu lỗi, đặt lại lúc 0 giờ Việt Nam. Để xem hạn mức thật, mở [Rate Limit trong Google AI Studio](https://aistudio.google.com/rate-limit), chọn dự án, bật **All models** rồi xem dòng **Gemini 3.1 Flash Lite** trong nhóm tạo văn bản. Ba cột RPM, TPM và RPD lần lượt cho biết số yêu cầu mỗi phút, số token đầu vào mỗi phút và số yêu cầu mỗi ngày. [Google tính hạn mức theo dự án](https://aistudio.google.com/docs/rate-limits) và đặt lại hạn mức ngày lúc 0 giờ Thái Bình Dương. Các khóa cùng dự án dùng chung hạn mức.

Sau khi lưu khóa đầu tiên, dán từng khóa mới vào ô khóa rồi bấm **Thêm dự phòng**. Để tự đổi khóa theo lịch, bật **Luân phiên khóa theo ngày của Google** rồi bấm **Chỉ lưu**. Trợ lý chọn một khóa trong nhóm luân phiên cho cả ngày theo giờ Thái Bình Dương. Tắt tùy chọn này để ưu tiên một khóa cố định. Mỗi lần mở lại ứng dụng vẫn giữ lịch và trạng thái khóa trên máy.

Trợ lý bỏ qua khóa tạm ngưng. Khi Google xác nhận khóa đang dùng hết hạn, bị thu hồi, bị lộ hoặc không hợp lệ, trợ lý ngưng dùng khóa đó rồi thử khóa hợp lệ tiếp theo. Khóa thuộc nhóm dự phòng riêng chỉ được dùng khi không còn khóa thường trực hợp lệ. Kiểm tra thanh toán của cả dự án dự phòng trước khi sử dụng.

Khi Google giới hạn lượt (lỗi 429), toàn bộ khóa cùng chờ theo thời gian Google trả về, mặc định 15 phút nếu Google không ghi thời gian. Nếu Google báo hết hạn mức ngày, trợ lý chờ ít nhất tới ngày mới của Google. Trong lúc đó, cửa sổ viết thử, Telegram và lịch thư mục ưu tiên bài Gemini đã lưu, sau đó dùng mẫu trên máy. Phần xem trước ghi rõ nguồn bài. Lịch đã xác nhận giữ nguyên nội dung.

Trợ lý gửi tên hàng trong danh mục, giọng viết và gợi ý tình huống chung. Ảnh, tên tệp, nhóm, ghi chú, tài khoản, lịch sử bài viết và số Zalo không được đưa vào yêu cầu viết. Số Zalo và ghi chú được ghép trên máy. Windows mã hóa khóa theo người dùng. Khóa không nằm trong tệp chuyển máy. Nếu hết lượt, mất mạng hoặc kết quả bị loại, lịch mới dùng bài có sẵn trên máy. AI có thể viết sai, hãy kiểm tra tên hàng, vật liệu và lời chào bán.

### Xem và đổi mẫu bài

Nếu bấm nút mà chưa thấy bot trả lời, mở **Lịch đăng → Telegram, chạy nền, sao lưu và VPS**. Xem giờ kiểm tra và lệnh gần nhất. Dòng “Telegram đã nhận phản hồi” xác nhận máy chủ đã nhận tin từ bot. Nếu bỏ lỡ nhiều lệnh xem menu quá 30 phút, khi chạy lại bot sẽ nhắc một lần để bạn chọn mục mới. Các lệnh tạm dừng hoặc tiếp tục đã quá 60 giây vẫn bị bỏ qua.

Khi đi vắng, chọn **Lịch đăng → Chạy nền** và giữ máy thức, có mạng. Dấu × trên cửa sổ Vũ Đạt sẽ tắt cả bot.

Trong Telegram, chọn **Ảnh chờ → 📝 Xem mẫu bài**. Chọn dòng sản phẩm và mặt hàng, bấm **Đổi mẫu** hoặc chuyển giữa **Thợ**, **Chủ kho** và **Ngắn gọn**. Có thể xem khi chưa có ảnh. Đây là ví dụ để đọc, không thay đổi bài trong lịch. Muốn kiểm tra bài dành cho ảnh sắp đăng, dùng **Ảnh chờ → Xem ảnh có logo và nội dung**.

Trên máy, dùng **Đổi mẫu** ở dưới ô nội dung. Thử gõ “bản lề cửa kho lạnh”, “nẹp V” hoặc “tay khóa” trong **Soạn nhanh** để xem đúng món. Ảnh minh họa chung sẽ được bỏ chọn khi chuyển sang món cụ thể. Bạn có thể đính kèm ảnh riêng.

Bài tự soạn có ba dòng mặc định. Dòng đầu cho biết xưởng bán hoặc nhận làm gì. Dòng giữa nêu công dụng, cách đặt hàng hoặc thông tin cần để báo giá. Cuối bài là số Zalo. Nếu bạn thêm ghi chú riêng, tool sẽ giữ lại trước dòng liên hệ. Xem [15 bài mẫu theo sản phẩm](docs/15-mau-chao-hang.md).

Với ảnh từ thư mục, tool ưu tiên tình huống và câu mở đầu chưa dùng gần đây ở từng nơi. Hai nhóm cùng chọn giọng thợ vẫn có thể nhận hai bài riêng. Trong **Xem thử**, đổi nơi đăng để đọc từng bản. Mẫu tự khai báo theo tiền tố tệp và bài đã duyệt giữ nguyên nội dung bạn chọn.

Nếu thích dùng chú thích hoặc tên tệp, bạn vẫn có thể dùng các mã sau.

| Sản phẩm | Chú thích Telegram |
| --- | --- |
| Cửa kho lạnh inox 304 hoặc 430 | `Cua-304` hoặc `Cua-430` |
| Panel EPS, panel chưa rõ lõi | `Panel-EPS`, `Panel` |
| Cửa chưa rõ mác | `Cua` |
| Nẹp U, nẹp V, thanh la, ảnh nhiều loại | `Nep-U`, `Nep-V`, `Thanh-la`, `Nep` |
| Bản lề, tay khóa, gioăng | `Ban-le`, `Tay-khoa`, `Gioang-cua` |
| Phụ kiện cửa trượt, phụ kiện tổng hợp | `Phu-kien-cua-truot`, `Phu-kien` |
| Vật tư tổng hợp | `Vat-tu-kho-lanh` |

Dùng `/status` để xem tình trạng lịch, `/pause` để tạm dừng, `/resume` để tiếp tục lịch đã tạm dừng từ Telegram. Các lệnh điều khiển cần máy đang chạy. Chúng không bật lại lịch bị dừng do lỗi. Ở phiên **Hẹn nháp**, bot chỉ nhận ảnh và báo trạng thái. Bot không nhận lệnh đăng thật qua chat.

## Chọn trang cá nhân

**Đăng thật một lần từ ảnh Telegram**

Lưu tài khoản Facebook ở mục **Lịch đăng**. Khi không có lịch chạy, vào **Thư mục ảnh**, bỏ chọn các nhóm, bấm **Xem thử**. Kiểm tra ảnh, logo và nội dung. Chọn **Đăng một lần lên trang cá nhân** rồi **Cho trợ lý đăng một lần** trong 5 phút. Trợ lý dùng đối tượng xem hiện tại trên Facebook và không bật lịch. Nút này dùng được cả khi danh sách nơi đăng đang trống.

Trong **Lịch sử**, lượt dừng trước khi gửi chưa dùng ảnh. Từ khi bắt đầu gửi, trợ lý giữ ảnh trong thư mục và đánh dấu đã dùng. Nếu kết quả chưa rõ, kiểm tra bài trên trang cá nhân trước khi xử lý tiếp. Khi đã ghép Telegram, bot báo kết quả gửi trong chat riêng.

- Trong **Lịch đăng**, lưu đường dẫn trang cá nhân của chính bạn hoặc ID Facebook. Vào **Nơi đăng → Thêm trang cá nhân của tôi**. Đánh dấu trang cá nhân và từng nhóm mong muốn trong **Soạn bài** hoặc **Thư mục ảnh**. Nơi mới không tự được chọn vào lịch cũ.
- Facebook giữ đối tượng xem hiện tại. Hãy kiểm tra đối tượng xem và tài khoản ở khung soạn trước khi bật đăng thật. Nếu không xác nhận được đường dẫn hoặc người đăng, tool dừng. Khi chuyển máy, lưu cùng tài khoản trước khi nhập lịch cá nhân.
- Để thử với ảnh từ Telegram, tắt tự đăng, gửi ảnh và chờ bot xác nhận. Đóng cửa sổ Vũ Đạt sau khi xem xong nháp cũ, mở **Hen-nhap-thu-muc.cmd**, chọn **Trang cá nhân của tôi** hoặc nhập một đường dẫn nhóm, đặt giờ rồi bấm **Hẹn điền nháp**.

## Duyệt lại một bài cá nhân cho một nhóm

Khi cửa sổ **Duyệt bài đăng nhóm** xuất hiện, kiểm tra tài khoản, tên nhóm, địa chỉ, nội dung và ảnh. Mở cửa sổ này chỉ hiển thị bản xem trước trên máy. Bấm **Hủy** hoặc nhấn Esc để bỏ lượt.

Nếu muốn gửi, tích ô xác nhận rồi bấm **Cho tool đăng vào nhóm** trong 15 phút. Trợ lý kiểm tra người đăng, tên nhóm và tư cách thành viên, sau đó điền nguyên nội dung và ảnh đã có logo. Lượt này giữ nguyên bài trên trang cá nhân, danh sách ảnh đã dùng và lịch tự động.

Xem **Lịch sử** để phân biệt bài đã đăng, bài chờ duyệt và lượt dừng trước khi gửi. Nếu Facebook chưa xác nhận rõ, kiểm tra bài trong nhóm trước khi làm gì thêm. Trợ lý không tự gửi lại.

## Hẹn một bài cá nhân vào một nhóm

Khi một bài đã được hẹn trong **Lịch đăng**, trợ lý lưu ảnh có logo, nội dung, tài khoản, nhóm và thời điểm chạy ngay trên máy. Bạn có thể xem hoặc hủy lịch trước giờ gửi. Đến giờ, trợ lý tự kiểm tra lại tài khoản, nhóm và tư cách thành viên rồi thực hiện một lượt. Không cần mở Codex hoặc xác nhận thêm trên máy. Giữ Vũ Đạt chạy, máy có mạng và Facebook còn đăng nhập.

Lượt hẹn riêng không bật lịch lặp của thư mục. Nếu hồ sơ hay nhóm không khớp, trợ lý dừng. Nếu Facebook báo **Chờ duyệt**, quản trị viên nhóm quyết định khi nào bài hiển thị. Trợ lý không gửi lại bài đó vào cùng nhóm.

Khi cùng bài được hẹn cho hai nhóm, mỗi nhóm có một giờ riêng trong **Lịch đăng**. Có thể hủy từng lượt. Giới hạn tổng số nhóm cho một bài tính cả nhóm đã đăng, nhóm đang chờ duyệt và nhóm có kết quả chưa rõ. Bài gốc trên trang cá nhân không tính vào số nhóm.

## Hẹn nháp một lần từ thư mục

1. Đăng nhập Facebook trong Chrome của Vũ Đạt. Xem xong bản nháp cũ thì đóng cửa sổ Vũ Đạt để nhường hồ sơ Chrome cho phiên mới.
2. Mở **Hen-nhap-thu-muc.cmd**. Chọn **Mở thư mục ảnh** rồi thả ảnh sản phẩm vào **Anh-cho-dang**. Nên đặt tên rõ như `Cua-304.jpg` hay `Panel-EPS.png` và chép xong trước giờ hẹn ít nhất 5 giây.
3. Chọn trang cá nhân đã lưu hoặc dán đường dẫn trang chính của một nhóm. Chọn ngày giờ trên máy, nhấn **Hẹn điền nháp** và giữ máy thức. Có thể hủy ngay trong cửa sổ này. Đóng cửa sổ sẽ hủy hẹn.
4. Đến giờ, ứng dụng chọn ảnh hợp lệ cũ nhất chưa dùng để đăng, kiểm tra logo và viết nội dung. Ứng dụng mở nơi đã chọn trong Chrome của Vũ Đạt rồi điền chữ và ảnh. Facebook có thể nhận dữ liệu ngay khi điền nháp. **Ứng dụng không bấm Đăng.**

Lượt này không sửa lịch thật, không đánh dấu ảnh là đã đăng và không lặp lại. Kiểm tra tài khoản, nhóm, nội dung và ảnh trong khung soạn. Nếu thông tin không khớp, giữ nguyên nút Đăng. Thư mục ảnh dùng lại khi thử lần sau nên có thể chọn lại cùng ảnh.

## Thiết lập khi nâng cấp

- Giải nén bộ 5.0 vào thư mục mới, đóng bản cũ rồi chạy **VuDat-Lich.exe**. Dùng cùng người dùng Windows sẽ giữ hồ sơ ở %LOCALAPPDATA%\\VuDatAgent. Kiểm tra đường dẫn ảnh cũ trước khi xóa hoặc di chuyển thư mục. Bản 5.0 sẽ tạm dừng lịch thật cũ nếu chưa lưu danh tính.
- Mở Facebook trong trình duyệt của trợ lý. Vào **Lịch đăng → Kiểm tra người đăng**, dán đường dẫn trang cá nhân hoặc ID chính xác rồi lưu. Sau khi mở khung soạn và ngay trước khi gửi, trợ lý đối chiếu đường dẫn người đăng với giá trị đã lưu. Tên hiển thị không đủ để xác nhận. Nếu Facebook ẩn liên kết hoặc dùng ID khác tên đường dẫn, trợ lý dừng để bạn kiểm tra. Chế độ thử nháp không bấm Đăng.
- **Lượt đăng cần kiểm tra** hiện ở Lịch đăng nếu bài gửi theo lịch bị ngắt. Xem từng nhóm và kiểm tra kết quả chưa rõ ở Lịch sử. **Gửi nhóm còn thiếu** gửi ngay bản đã lưu tới các nhóm chưa gửi hoặc được bạn xác minh là chưa gửi. Không tự thử lại nhóm đã đăng hoặc chờ duyệt. **Bỏ phần còn lại** kết thúc lượt dở. Bật lại lịch khi đã xử lý xong. Nếu tự đăng từ thư mục bị tắt do lỗi, kiểm tra rồi bật lại riêng.
- Trước khi chạy không giám sát, thử điền nháp và kiểm tra tài khoản, nội dung, ảnh, quyền đăng trong nhóm. Bộ kiểm thử dùng nhóm mô phỏng. Bố cục thật khác mẫu có thể khiến trợ lý dừng.

## Chạy nền và VPS

Trong **Lịch đăng → Telegram, chạy nền, sao lưu và VPS**, chọn thời gian nghỉ 30 giây, 1, 3, 5 phút hoặc giữ mở. Bấm **Lưu tùy chọn**, sau đó **Chạy nền**. Cứ 10 giây trợ lý kiểm tra xem đã đến lúc đóng trình duyệt riêng và giải phóng bộ nhận dạng chữ chưa. Chrome đang dùng để làm việc khác, bản nháp đang xem và ảnh gốc đều được giữ nguyên.

- **Khi rảnh**, bot vẫn nhận lệnh, giữ lịch và tự mở Chrome để xử lý ảnh hoặc đến giờ hẹn. **Hướng dẫn → Trạng thái máy** trong Telegram cho biết trình duyệt đang mở hay đang nghỉ.
- **Khi Chrome lỗi** trong lịch đăng nhóm, bản chạy nền mở lại trình duyệt riêng. Nếu lỗi tạm thời xảy ra trước bước gửi, trợ lý thử thêm một lần. Nhóm có lỗi riêng như thiếu quyền đăng hoặc có sẵn nháp sẽ được bỏ qua để xử lý nhóm kế tiếp. Sai người đăng, hết phiên, cảnh báo tài khoản hoặc yêu cầu dừng sẽ ngắt cả lượt. Nếu chưa rõ kết quả sau bước gửi, trợ lý không bấm lại. Tiến trình giám sát tự khởi động lại bot nền nếu bot thoát bất thường hoặc ngừng phản hồi. Thoát bằng menu ở khay hệ thống là dừng có chủ đích.
- **Báo cáo Telegram** gửi kết quả từng nhóm và tổng kết lượt. Nếu Telegram mất kết nối, bot giữ báo cáo để thử gửi lại trong tối đa một giờ. Thử gửi lại báo cáo không đăng thêm bài Facebook.
- **Kiểm tra bài chưa rõ**. Nếu Facebook không báo kết quả sau khi gửi, bản chạy nền có thể mở Chrome để đọc lại bài của bạn. Nếu trình duyệt bị lỗi khi kiểm tra, bot thử đọc lại tối đa một lần nữa. Việc đối chiếu diễn ra trong vòng 30 phút kể từ khi gửi và không mở khung soạn. Nếu chưa xác minh được, lịch vẫn tạm dừng.
- **Hẹn lại nhóm chưa gửi**. Vào **Kết quả** hoặc **Lịch đăng → Đăng lại nhóm lỗi**. Đọc lại tên nhóm, tên ảnh và lời chào, rồi chọn hẹn sau 5 hoặc 15 phút. Thời gian tính từ khi xác nhận, nút xác nhận hết hạn sau 2 phút. Trợ lý dùng bản đã lưu, bỏ qua nhóm đã đăng hoặc chờ duyệt. Với lượt có kết quả chưa rõ, có lịch khác đang chờ hoặc gồm cả trang cá nhân, hãy kiểm tra trên máy trước. Nút hẹn lại dành cho các lượt nhóm đã hẹn qua Telegram.
- **Facebook** được kiểm tra khi đồng bộ nhóm, khi đăng và định kỳ khoảng 6 giờ nếu đã bật thông báo và lưu nick. Khi gặp trang đăng nhập hoặc xác minh, bot báo riêng. Trường hợp lỗi mạng hay đổi giao diện có thể chỉ nhận được thông báo lỗi của lượt đăng. Mở lại Facebook trong Vũ Đạt để kiểm tra, đăng nhập rồi cập nhật nhóm. Kiểm tra lịch đã dừng trước khi bật lại.
- **Dọn dẹp** chỉ xử lý tệp Telegram tải dở đúng định dạng của tool và tệp dữ liệu tạm còn sót của lịch đã xong, hủy hoặc lỡ giờ, sau ít nhất 24 giờ. Không dọn ảnh đã dùng, ảnh gốc, hồ sơ trình duyệt hoặc lượt chưa rõ kết quả.

### Tự chạy sau khi VPS khởi động lại

1. Trên VPS Windows có giao diện, dùng một tài khoản Windows riêng có mật khẩu. Đặt bộ ứng dụng trong thư mục cố định chỉ người dùng đó được sửa. Chuyển dữ liệu, đăng nhập Facebook, ghép lại Telegram và nhập khóa Gemini trên VPS. Thoát hẳn bot trên máy cũ. Tránh chạy hai máy chung bot.
2. Trong phần **VPS**, bấm **Xuất cấu hình khởi động VPS**. Tệp XML chỉ dùng cho đúng tài khoản và đường dẫn hiện tại. Tắt tùy chọn mở bảng điều khiển khi đăng nhập Windows để tránh chạy hai bản.
3. Mở **Task Scheduler** với quyền quản trị → **Import Task** → chọn tệp XML vừa xuất. Đặt tên **VuDat-VPS**, giữ đúng tài khoản vừa cấu hình, chọn **Run whether user is logged on or not** và bấm OK. Nhập mật khẩu Windows chỉ trong cửa sổ của Windows. Nếu đổi mật khẩu hoặc chuyển thư mục, cập nhật tác vụ.
4. Thoát bản có cửa sổ. Chọn **Run** trên tác vụ rồi kiểm tra **Trạng thái máy** trong Telegram. Bản VPS chạy ẩn, không có biểu tượng ở khay. Thử khởi động lại VPS khi không có bài đang gửi. Đợi khoảng 2 phút và kiểm tra bot trước khi kết nối Remote Desktop. Windows sẽ gọi tác vụ sau 45 giây từ lúc khởi động nếu đã cài đúng.
5. Để bảo trì, chạy **Dung-VPS.cmd** với cùng tài khoản. Đợi tác vụ về **Ready**, mở **VuDat-Lich.exe**, làm xong thì thoát và chạy lại tác vụ. Muốn ngừng lâu dài, tắt tác vụ bằng **Disable** và chạy **Dung-VPS.cmd**. Xem [tài liệu Microsoft về tác vụ khởi động](https://learn.microsoft.com/en-us/windows/win32/taskschd/boot-trigger-example--xml-).

### Cảnh báo cả khi VPS mất mạng hoặc tắt

Tiến trình trên máy có thể báo lỗi khi còn mạng. Để báo sự cố mất cả máy, tạo một kiểm tra riêng trên [Healthchecks.io](https://healthchecks.io/docs/) với Period 2 phút và Grace Time 3 phút. Kết nối [Telegram của Healthchecks](https://healthchecks.io/integrations/telegram/) với chat riêng. Trong phần **VPS**, bật tín hiệu, nhập URL riêng dạng https://hc-ping.com/UUID rồi lưu. URL được Windows bảo vệ theo tài khoản. Trợ lý chỉ gọi URL này sau khi bot đọc được cập nhật Telegram, tối đa một lần mỗi phút. Dịch vụ nhận IP kết nối và thời điểm, không nhận nội dung chat, ảnh hoặc khóa bot.

Kiểm tra tín hiệu đầu tiên trên Healthchecks trước khi trông cậy vào báo động. Thử dừng bot khi lịch trống, đợi thông báo rồi bật lại. Tạm dừng kiểm tra tại Healthchecks nếu chủ động tắt máy lâu. Việc tắt gửi tín hiệu trong Vũ Đạt không xóa kiểm tra bên ngoài.

## Tùy chọn trên máy này

Mở **Lịch đăng → Telegram, chạy nền, sao lưu và VPS**. Mặc định, bản chạy nền đóng Chrome riêng sau một phút rảnh và dọn tệp tạm mỗi ngày. Khi đã ghép Telegram, chức năng báo lỗi và kiểm tra đăng nhập Facebook được bật sẵn. Bạn có thể thay đổi rồi bấm **Lưu tùy chọn**.

- **Mở khi đăng nhập Windows** tạo lối tắt VuDatAgent.lnk trong Startup của người dùng hiện tại. Khi di chuyển thư mục, lưu lại để cập nhật đường dẫn. Bỏ chọn và lưu để gỡ. Máy vẫn cần được đăng nhập.
- **Sao lưu** đặt mật khẩu từ 8 ký tự và cất riêng. Mỗi ngày khi phần mềm chạy và không có lượt dở, tạo tệp chuyển máy đã mã hóa trong Downloads/VuDat-Backups. Dùng mục Chuyển máy để khôi phục. Không có ảnh gốc, ảnh nháp chưa hẹn trong trình duyệt, phiên Facebook hay khóa Telegram. Mặc định giữ tất cả. Nếu chọn 7, 14 hoặc 30 bản gần nhất, chỉ sau khi ghi được bản mới, trợ lý mới xóa bản tự động cũ do chính máy này theo dõi. Hãy sao chép bản sao sang thiết bị khác để phòng hỏng ổ đĩa.
- **Telegram** dùng một bot riêng tạo qua @BotFather. Ghép tài khoản theo phần Điện thoại ở trên. Không gửi token cho người khác. Token và mật khẩu bản sao chỉ lưu trên máy với Windows DPAPI. Khi bật, bot gửi thống kê tóm tắt các lượt theo lịch, không kèm ảnh và nội dung bài. Bot nhận /status, /pause và /resume từ đúng tài khoản trong chat riêng. Lệnh điều khiển /pause và /resume quá 60 giây bị bỏ qua. Lệnh chỉ đọc /help và /status được trả lời trong vòng 30 phút nếu bị trễ. /resume chỉ bật lại sau /pause của bot, không vượt trạng thái tạm dừng do lỗi. Không dùng chung bot với dịch vụ khác.
- **Thư mục ảnh → Nội dung theo nơi đăng** cho phép dùng giọng thợ thi công, chủ kho hoặc ngắn gọn. Thêm thông tin chung áp dụng cho mọi bài và các mẫu riêng theo dạng mã | tên hàng | nội dung. Ví dụ dùng mã quatlanh cho file quatlanh-01.jpg. Trong Xem thử, chuyển nhóm để đọc từng bản.
- Nếu đã cài Ollama và mô hình cục bộ, bạn có thể chọn viết lại tự động. Thông số và số liên hệ được đối chiếu sau khi viết. Mô hình có thể thay đổi câu chữ và ý nghĩa giữa các lượt. Hãy thử kỹ trước khi bật. Dùng mẫu mặc định nếu cần câu chữ ổn định.

## Chỉ cần bỏ ảnh vào một thư mục

1. Mở **VuDat-Lich.exe → Mở Facebook**. Đăng nhập đúng nick và kiểm tra danh tính dùng để đăng trong từng nhóm. Trong **Hội nhóm**, lưu các nhóm cho phép bạn đăng bán.
2. Vào **Lịch đăng**, chọn ngày trong tuần, nhập giờ Việt Nam như **08:00, 14:00** và bấm **Lưu giờ**.
3. Vào **Thư mục ảnh → Mở thư mục**. Thư mục mặc định là **Anh-cho-dang** nằm cạnh tệp chạy. Bạn cũng có thể chọn một thư mục riêng trên máy. Chỉ cho ảnh được phép đăng vào đó, tránh dùng thư mục chung với ảnh gia đình, báo giá hay giấy tờ.
4. Chép ảnh vào thư mục, đánh dấu các nhóm nhận bài, kiểm tra số Zalo và bấm **Xem thử**. Xem thử chỉ xử lý trên máy và giữ ảnh trong lượt chờ. Nếu cần, đánh dấu ô giữ máy thức khi cắm điện.
5. Bấm **Bật tự đăng** và xác nhận một lần. Từ giờ, đến mỗi khung giờ trống, trợ lý chọn một ảnh mới, gắn logo Vũ Đạt, soạn một bài rồi tự bấm Đăng lần lượt ở từng nhóm đã chọn. Không hỏi lại từng bài hoặc từng nhóm. Muốn thay nhóm, đổi giờ hoặc đổi thư mục, tắt tự đăng trước.
6. Chọn **Lịch đăng → Chạy nền**. Máy cần thức, có mạng và duy trì đăng nhập Facebook. Nếu chưa cài tác vụ VPS, sau khi khởi động lại máy hãy đăng nhập Windows rồi mở lại **VuDat-Lich.exe**. Nhấp đúp biểu tượng Vũ Đạt gần đồng hồ Windows để xem **Lịch sử**, mở nội dung theo tên ảnh hoặc tạm dừng lịch.

### Đặt tên ảnh

| Ví dụ | Bài được soạn |
| --- | --- |
| Cua-304.jpg, Cửa inox 304-02.png | Cửa kho lạnh inox 304 |
| Cua-430.jpg | Cửa kho lạnh inox 430 |
| Cua-kho-lanh.jpg | Cửa kho lạnh, không tự đoán mác inox |
| Panel-01.jpg | Panel chưa rõ vật liệu, không ghi EPS |
| Panel-EPS-01.jpg | Panel EPS của xưởng |
| Nep-U.jpg, Nep-V.jpg, Thanh-la.png | Bài riêng cho từng loại nẹp hoặc thanh la |
| Ban-le.jpg, Tay-khoa.jpg, Gioang-cua.jpg | Bài riêng cho từng phụ kiện |
| Phu-kien-cua.webp | Bài chung về phụ kiện cửa kho lạnh |

Mặc định, tool ưu tiên tên file. Ảnh khớp mẫu xưởng được đối chiếu bằng mã nhận dạng. Nếu tên ghi cả 304 và 430 hoặc trái với mẫu đã biết, ảnh đó bị bỏ qua. Tên ảnh mới do bạn đặt là nguồn thông tin chính, hãy kiểm tra đúng mác inox. Chế độ sản phẩm cố định áp dụng cho cả thư mục.

Nếu tên không chỉ rõ sản phẩm và không khớp mẫu, AI trên máy sẽ thử phân loại. Kết quả có thể sai. Ảnh chưa đủ độ tin cậy và file ghi PU hoặc PIR được bỏ qua. Đặt tên chính xác để trợ lý nhận diện. Trợ lý bỏ qua một số ảnh có vẻ là giấy tờ, người hoặc vật ngoài ngành. Không dùng bước này để sàng lọc ảnh riêng tư. Câu chữ được phối từ các mẫu tiếng Việt của xưởng theo loại hàng, có số liên hệ và lời mời báo giá. Mặc định không gọi API trả phí. Ollama và Gemini là lựa chọn riêng, cần tự bật.

### Chọn ảnh và xử lý sự cố

- JPG, JPEG, PNG hoặc WebP tối đa 24 MB, mỗi chiều từ 90 px. Chỉ đọc file trực tiếp trong thư mục, theo thứ tự thêm vào. Sau khi chép xong, đợi ít nhất 5 giây. Dùng ảnh gốc chưa gắn logo. Ảnh đã xuất từ tool còn dấu nhận dạng và ảnh danh mục có sẵn logo sẽ được giữ nguyên.
- Ảnh gốc không bị sửa hay xóa. Đổi tên hoặc sao chép nguyên file không tạo lượt mới. Ảnh đã chỉnh sửa hay nén lại có thể được xem là ảnh mới. Có thể chuyển ảnh đã dùng sang nơi khác để thư mục gọn hơn.
- Lịch tạo trong bảng điều khiển chỉ dùng ảnh mới. Muốn dùng lại ảnh cũ với bài mới, cài lịch trong Telegram. Bài hẹn riêng được ưu tiên nếu trùng phút. Tool bỏ qua giờ đã qua khi mở lại. Nút **Tạm dừng lịch** áp dụng cho cả hai kiểu hẹn.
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
2. Gõ “Viết bài cửa inox 304 cho thợ”, “Panel EPS cho chủ kho” hoặc “Bài ngắn về nẹp U” rồi bấm **Soạn nhanh**. Trợ lý nhận diện sản phẩm rồi chọn lời chào bán phù hợp. Bấm **Đổi mẫu** để xem bản tiếp theo. Có thể sửa nội dung hoặc thay ảnh. Nút **Thử trên máy** kiểm tra bằng một nhóm mô phỏng, không gửi gì lên Facebook.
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
4. Trong **Lịch đăng**, bấm **Chạy nền** để đóng các tab của trợ lý và chuyển sang chạy ẩn. Trợ lý sẽ tự bấm Đăng cho các bài bạn đã hẹn. Không tắt máy, gập nắp laptop hoặc đăng xuất Windows. Có thể chọn **Giữ máy thức khi cắm sạc** khi hẹn bài. Đóng tab trợ lý bằng dấu × khi đang ở chế độ có cửa sổ sẽ thoát ứng dụng. Nếu chưa cài tác vụ VPS, sau khi Windows khởi động lại, cần đăng nhập và mở lại VuDat-Lich.exe hoặc bật mở cùng Windows.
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

- Bạn dùng được kho bài trên máy mà không cần khóa API. Chức năng Gemini chỉ chạy khi bạn tự cấu hình.
- **Ollama** là chức năng viết lại tùy chọn. Nếu muốn, mở **Them-AI-tuy-chon.cmd**. Tệp hướng dẫn cài [Ollama cho Windows](https://ollama.com/download/windows) và hỏi trước khi tải [Qwen3 1.7B, khoảng 1,4 GB](https://ollama.com/library/qwen3:1.7b). Chỉ cần tải mô hình một lần. Sau khi Ollama chạy, chọn mô hình trong **Ollama**. Không cần thực hiện bước này nếu dùng Soạn nhanh. Luôn kiểm tra các thông tin do AI viết.
- Bản nháp chữ, các nhóm đã lưu và lịch sử nằm trong **%LOCALAPPDATA%\VuDatAgent\data.json**. Ảnh nháp được lưu trong hồ sơ trình duyệt riêng. Bấm dấu × trên từng ảnh để bỏ khỏi nháp. Ảnh và bài đã duyệt cho lịch chờ được lưu riêng trong thư mục **Lich** đến khi chạy hoặc hủy. Chọn lại nhóm khi mở lại ứng dụng. Thư mục **TrinhDuyet** chứa hồ sơ Chrome có phiên đăng nhập, không chia sẻ hoặc đưa vào tệp ZIP. Đăng xuất trên Facebook khi muốn kết thúc phiên.
- Để kiểm tra mã nguồn, mở PowerShell trong thư mục ứng dụng và chạy `node --test test/*.test.cjs`. Các bài kiểm thử dùng dữ liệu tạm và chặn yêu cầu tới Facebook thật.
