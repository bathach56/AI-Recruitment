# Chatbox trợ lý nghề nghiệp dùng Gemini

Chatbox **Hỏi AI** của ứng viên dùng Gemini API qua Python service. Không cần Ollama. Chức năng đối chiếu CV với JD vẫn dùng TF-IDF, Sentence-BERT và Hybrid hiện có.

## Cấu hình lần đầu (Windows CMD)

1. Tạo API key tại [Google AI Studio](https://aistudio.google.com/apikey). Không gửi key qua chat, không đưa vào JavaScript/Git hoặc ảnh chụp màn hình.
2. Dừng Python service cũ bằng Ctrl+C trong đúng terminal chạy cổng 8000.
3. Mở CMD và chạy (thay giá trị key trên máy của bạn):

```cmd
cd /d "C:\Users\phucthinhtran\Desktop\AI-Recruitment\backend test"
set GEMINI_API_KEY=THAY_BANG_API_KEY_CUA_BAN
set GEMINI_MODEL=gemini-3.5-flash-lite
.\.venv\Scripts\python.exe -m uvicorn api:app --host 127.0.0.1 --port 8000
```

Các biến trên chỉ có hiệu lực trong CMD hiện tại và tiến trình Python khởi chạy từ đó. Đóng CMD thì cần cấu hình lại. Đừng ghi key vào source hoặc file .cmd dùng chung. Không cần cài thêm SDK/package. Mặc định model là `gemini-3.5-flash-lite`; đổi `GEMINI_MODEL` thành model có quyền truy cập trên tài khoản rồi khởi động lại Python nếu cần. Model 2.5 có giới hạn truy cập cho dự án mới theo tài liệu Google hiện tại, nên không dùng làm mặc định.

4. Dừng/build/chạy lại web trong Visual Studio, chọn profile HTTPS. Đăng nhập ứng viên, mở **Hỏi AI**, bấm **Kiểm tra AI**.
5. Chọn CV nếu muốn, đánh dấu đồng ý gửi dữ liệu đến Google rồi nhập câu hỏi. Tạo cuộc trò chuyện mới, đổi CV hoặc mở lịch sử khác sẽ yêu cầu xác nhận lại.

Nếu dùng PowerShell, thiết lập bằng `$env:GEMINI_API_KEY = 'KEY_CUA_BAN'` và `$env:GEMINI_MODEL = 'gemini-3.5-flash-lite'` trước khi chạy Python trong cùng cửa sổ. Không dùng lệnh CMD `set` để cấu hình biến môi trường trong PowerShell.

## Dữ liệu gửi đến Google

Mỗi lượt gửi gồm câu hỏi, lịch sử trong cuộc trò chuyện hiện tại, văn bản trích từ CV đã chọn (hoặc thông báo không dùng CV), chủ đề hội thoại và danh sách tin tuyển dụng liên quan. CV gốc không được upload sang Files API; chỉ gửi văn bản. Không tự gửi dữ liệu khi chỉ mở/xem lịch sử; nút Kiểm tra AI chỉ gọi metadata model, không gửi CV/câu hỏi. API backend từ chối gửi chat nếu thiếu `shareWithGemini: true`, kể cả lịch sử đã tạo khi còn chạy local.

Google xử lý dữ liệu theo điều khoản Gemini API; chính sách miễn phí/trả phí khác nhau. Khi demo dùng CV giả lập. Xóa cuộc trò chuyện trên web xóa bản lưu ở SQL, không phải yêu cầu xóa dữ liệu phía Google. Xem [giá và dữ liệu](https://ai.google.dev/gemini-api/docs/pricing), [điều khoản](https://ai.google.dev/gemini-api/terms).

Key nằm trong biến môi trường Python, được gửi bằng header `x-goog-api-key` đến HTTPS cố định `generativelanguage.googleapis.com`. Không cho cấu hình URL đích tùy ý, không theo redirect, không log key/prompt hoặc trả lỗi upstream nguyên bản cho trình duyệt. Không fallback sang dịch vụ khác, không tự retry yêu cầu sinh câu trả lời để tránh phát sinh thêm lượt gọi không rõ ràng.

## Dữ liệu ứng dụng và giới hạn

- CV được backend kiểm tra quyền sở hữu; chỉ Candidate sở hữu cuộc trò chuyện được đọc/gửi/xóa. Không dùng tin nhắn với công ty làm ngữ cảnh.
- Lịch sử và snapshot CV lưu trong bảng `InterviewSessions` hiện có; không thay schema. Xóa cuộc trò chuyện giữ CV gốc; xóa CV gốc không tự xóa snapshot đã lưu.
- Mỗi lượt truy hồi tối đa 200 tin mới nhất đang Published, còn hạn, không phải tin/công ty demo; lấy tối đa 4 tin theo số từ trùng với CV/câu hỏi. Đây là truy hồi từ khóa, chưa phải thứ hạng matching được kiểm chứng; không bảo đảm tìm hết mọi việc phù hợp.
- Liên kết chỉ được tạo từ ID tin trong danh sách backend đã cung cấp; nội dung AI vẫn có thể sai. Câu hỏi phỏng vấn là dự đoán, không phải thông tin nội bộ công ty.
- Giới hạn giữ nguyên: CV 8.000 ký tự, câu hỏi 2.000, CV+hội thoại 16.000, ngữ cảnh tin 8.000; 20 lượt/cuộc, 20 cuộc/tài khoản, 6 yêu cầu tạo/gửi mỗi phút. Gemini trả lời tối đa 1.536 output token và 6.000 ký tự; kết quả bị cắt/chặn/trống bị từ chối. Chưa stream chữ.
- Metadata model thành công không bảo đảm còn quota sinh câu trả lời. Hết hạn mức API trả 429, mất kết nối hoặc sai key/model trả lỗi khả dụng, không giả lập câu trả lời thành công. Câu hỏi đang soạn giữ trong tab để thử lại; chỉ lưu cặp câu hỏi/trả lời sau khi AI thành công.
- Không có số đo tốc độ/chất lượng Gemini thật ở lần chuyển đổi này vì chưa có key được cấu hình cho bài chạy thực tế.

## Kiểm tra

```powershell
node --test webAI/tests/*.test.cjs
dotnet run --project tests/InterviewChecks/InterviewChecks.csproj
```

Từ `backend test`: `.\.venv\Scripts\python.exe -m unittest discover -s tests -p test_interview_coach.py -v`.

Test tự động dùng phản hồi giả lập: header key, model/role/system instruction, không lộ lỗi upstream, quota, kết quả bị chặn/cắt, đồng ý chia sẻ dữ liệu, retry và quyền. Kiểm tra thật sau cấu hình: hỏi chung, chọn CV, gợi ý tin/mở liên kết, mở lại lịch sử, thử khi tắt mạng; hai tài khoản không đọc được cuộc trò chuyện của nhau.

Tham khảo: [GenerateContent REST](https://ai.google.dev/api/generate-content), [model Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite), [bảo vệ API key](https://ai.google.dev/gemini-api/docs/api-key).
