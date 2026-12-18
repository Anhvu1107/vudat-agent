# Nhận diện ảnh trên Windows x64

Bản này dùng CPU. Không cần Python, GPU, tài khoản AI hoặc tải thêm mô hình khi chạy.

- [CLIP ViT-B/32, bản ONNX của Xenova](https://huggingface.co/Xenova/clip-vit-base-patch32/tree/6b7c523703ae26e39be4b03774966f8571c7f523) dùng tệp onnx/vision_model_quantized.onnx. SHA-256 là 583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299. Xem LICENSE-clip.txt.
- [ONNX Runtime 1.22.0](https://github.com/microsoft/onnxruntime/tree/v1.22.0) gồm onnxruntime-node và onnxruntime-common cho Windows x64. Xem LICENSE-onnxruntime.txt và ThirdPartyNotices.txt.
- vectors.json chứa đặc trưng của các mô tả sản phẩm, tạo trước bằng launcher/clip-vectors.cjs, tokenizer.json và text_model_quantized.onnx của cùng phiên bản. workshop.json chứa đặc trưng của năm ảnh mẫu trong ui/img. Mã so sánh nằm trong lib/recognize.cjs.
- Mẫu cửa inox được gộp thành một loại khi so sánh bằng AI. Mác inox chỉ lấy từ tên file, mẫu đã biết trùng mã SHA-256 hoặc lựa chọn cố định của người dùng.
