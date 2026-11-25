 > Tài liệu lịch sử: trang `/Messages` và các nút nhắn tin đã được gỡ theo yêu cầu. Hướng dẫn giao diện bên dưới không còn áp dụng. Chatbox Hỏi AI dùng Gemini vẫn hoạt động riêng.

# Chat ứng viên và công ty

## Sử dụng

Khởi động lại web sau khi cập nhật source. Lần khởi động đầu sẽ bổ sung bảng `ApplicationMessages` vào SQL Server theo cơ chế nâng cấp SQL hiện có. Không xóa hoặc đổi dữ liệu cũ. Dự án chưa dùng EF migrations. Tài khoản SQL chạy web phải có quyền tạo bảng như các lần nâng cấp Documents/CvReview trước đây.

1. Ứng viên nộp hồ sơ vào một tin tuyển dụng.
2. Ứng viên mở **Việc đã ứng tuyển**, chọn hồ sơ, bấm **Nhắn tin với công ty**.
3. Công ty mở **Quản lý tuyển dụng → Hồ sơ ứng tuyển**, chọn **Nhắn tin** ở đúng ứng viên.
4. Hai bên cũng có thể mở mục **Tin nhắn** trên thanh điều hướng (`/Messages`). Mỗi hồ sơ ứng tuyển là một hội thoại, kể cả khi chưa có tin.
5. Gửi nội dung và giữ trang mở: tin mới cập nhật mỗi 5 giây khi tab đang hiển thị. Danh sách hiển thị số tin chưa đọc, tin của mình có trạng thái đã gửi/đã đọc. Chỉ đánh dấu đã đọc khi mở hội thoại trong tab đang hiển thị.

Một người ứng tuyển nhiều tin của cùng công ty có nhiều hội thoại riêng theo từng hồ sơ. Chưa ứng tuyển thì chưa nhắn tin được. Công ty chỉ trao đổi với ứng viên đã nộp vào tin của mình. Admin không có quyền xem hội thoại qua chức năng này.

Giới hạn bản đầu: tin văn bản tối đa 2.000 ký tự, tối đa 30 yêu cầu gửi mỗi phút cho một tài khoản. Không upload tệp, sửa/xóa tin, trạng thái đang nhập, gọi thoại hoặc chatbot AI. Hai bên vẫn quyết định kết quả tuyển dụng qua chức năng trạng thái/phản hồi hiện có. Chat không tự cập nhật trạng thái hồ sơ và không gọi dịch vụ AI.

## Dữ liệu và API

- `ApplicationMessages`: khóa `Id` tăng dần, khóa ngoại `ApplicationId`, chủ thể người gửi, `ClientMessageId`, nội dung, thời điểm tạo/đọc.
- Người gửi lấy từ phiên đăng nhập; API không nhận ID người nhận hoặc vai trò do client chọn.
- Mỗi request đọc/gửi/đánh dấu đọc kiểm tra quyền theo ứng viên và công ty sở hữu tin. Hồ sơ ngoài quyền trả 404, chưa đăng nhập trả 401, sai vai trò trả 403.
- Tin nhắn chỉ là văn bản; giao diện escape HTML. API ghi dữ liệu yêu cầu CSRF token.
- Khóa duy nhất `(ApplicationId, SenderSubject, ClientMessageId)` tránh tạo tin trùng khi client gửi lại cùng yêu cầu. Nếu lỗi mạng, nội dung được giữ lại để thử gửi tiếp. Bản nháp chỉ nằm trong bộ nhớ tab, không lưu khi tải lại trang.
- `GET /api/messages?beforeApplicationId=...`: tối đa 50 hồ sơ, thứ tự ID hồ sơ giảm dần; không phải thứ tự hoạt động gần đây.
- `GET /api/messages/{applicationId}?before=...`: tối đa 50 tin gần nhất hoặc trước ID được chỉ định. Nút tải tin cũ tiếp tục lịch sử.
- `POST /api/messages/{applicationId}`: `{ "content": "...", "clientMessageId": "UUID" }`.
- `POST /api/messages/{applicationId}/read`: `{ "throughId": 123 }`. Chỉ cập nhật tin đối tác, không cập nhật tin của mình.

Không lưu bản chat trong bảng Notifications và không đưa nội dung chat vào phản hồi tuyển dụng. Dữ liệu chat được lưu nguyên văn trong SQL Server, dùng cùng bảo vệ truy cập của ứng dụng; không phải mã hóa đầu cuối. Các công cụ reset dữ liệu cũ không tự xóa lịch sử chat mới; không chạy chúng để cài chức năng này.

## Kiểm tra thủ công

Nếu đã cài bộ QA, dùng `qa-candidate-a@recruitai.test` và `qa-company-a@recruitai.test` trong hai trình duyệt/profile khác nhau. Mật khẩu nằm trong tệp local accounts của bộ QA.

| Bước | Thao tác | Mong đợi |
|---|---|---|
| 1 | Ứng viên mở hồ sơ Backend của công ty A và nhắn “Xin chào công ty” | Tin xuất hiện bên phải, ô soạn trống sau khi server xác nhận |
| 2 | Công ty A mở Tin nhắn | Hội thoại đúng ứng viên/JD, có số chưa đọc |
| 3 | Công ty mở hội thoại, gửi câu trả lời | Ứng viên nhận tin trong lần cập nhật tiếp theo; tin ứng viên hiển thị đã đọc |
| 4 | Chuyển sang hội thoại khác rồi quay lại | Nội dung soạn chưa gửi vẫn còn trong cùng tab |
| 5 | Refresh trang hoặc khởi động lại web | Tin đã gửi vẫn còn; bản nháp chưa gửi có thể mất |
| 6 | Công ty B hoặc ứng viên B mở `/Messages?application=ID_HỒ_SƠ_CỦA_A` | Không đọc/gửi được tin của A |
| 7 | Gửi nội dung `<img src=x onerror=alert(1)>` | Hiển thị chữ nguyên văn, không thực thi HTML/JavaScript |
| 8 | Mất mạng khi gửi rồi gửi lại cùng nội dung sau khi có mạng | Nội dung không bị xóa trước khi xác nhận; không thêm tin trùng cho cùng mã yêu cầu |
| 9 | Tạo hơn 50 tin và tải tin cũ | Không trùng/bỏ tin giữa các trang lịch sử |
| 10 | Chưa đăng nhập hoặc Admin mở `/Messages` và API | Bị từ chối theo quyền |

## Kiểm tra tự động

```powershell
node --test webAI/tests/messages.test.cjs
dotnet run --project tests/ChatChecks/ChatChecks.csproj
dotnet run --project tests/ChatChecks/ChatChecks.csproj -- --sql
```

Lệnh mặc định kiểm tra dịch truy vấn SQL và validation, không kết nối database. `--sql` kiểm tra quyền truy cập chéo, gửi/đọc tin, retry, số chưa đọc và phân trang trên database phát triển; dữ liệu thử nằm trong transaction được rollback. Việc bổ sung bảng nếu thiếu nằm ngoài transaction thử và được giữ lại.

Trong môi trường thực hiện thay đổi, build, kiểm tra frontend và dịch truy vấn đã chạy thành công. Kiểm tra tích hợp SQL chưa chạy xong vì môi trường công cụ không kết nối được SQL LocalDB của người dùng. Kiểm tra trình duyệt gửi tin đã thực hiện với API giả lập cục bộ, không chứng minh việc lưu SQL hoặc nhắn giữa hai tài khoản thật đã hoạt động. Cần chạy các bước trên trên máy người dùng.
