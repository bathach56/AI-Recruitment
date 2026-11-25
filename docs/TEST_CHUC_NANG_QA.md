# Bộ dữ liệu test chức năng QA v1

Đây là dữ liệu giả lập kiểm thử chức năng, không phải ground truth hoặc kết quả nghiên cứu. Công cụ chỉ thêm dữ liệu vào schema hiện có; không xóa database, không đổi mật khẩu/tài khoản cũ, không tạo schema. Dùng trên database phát triển đã chạy được ứng dụng. Không chạy các lệnh `--replace-demo-data` hoặc `--reset-five-sectors` để cài bộ này.

## Cài dữ liệu

Mở PowerShell bằng tài khoản Windows kết nối được SQL LocalDB:

```powershell
cd C:\Users\phucthinhtran\Desktop\AI-Recruitment
.\tools\Seed-FunctionalFixtures.ps1
```

Mặc định kết nối `AIRecruitmentDb` trên `(localdb)\MSSQLLocalDB`, giống cấu hình Development. Nếu ứng dụng dùng database khác, đặt biến môi trường `ConnectionStrings__Recruitment` trùng với ứng dụng trước khi chạy. Không tự chuyển sang database mới.

Chỉ coi là thành công khi thấy thông báo **Đã bổ sung: 7 tài khoản...**. Nếu kết nối SQL thất bại thì chưa có dữ liệu được ghi. Toàn bộ seed nằm trong một transaction. Chạy lại sau khi thành công không reset các bước bạn đã test; nếu email QA trùng hoặc thiếu tệp mật khẩu, công cụ dừng thay vì ghi đè.

Tệp local nằm dưới `webAI/App_Data/functional-fixtures-v1/` (đã bị Git bỏ qua):

- `accounts.json`: email, vai trò, mật khẩu ngẫu nhiên; SQL chỉ lưu password hash.
- `manifest.json`: ID thực tế của công ty, ứng viên, CV, tin và hồ sơ ứng tuyển. Không đoán ID.
- `cv-1.docx`: C#, ASP.NET Core, SQL Server; ghi rõ 4 năm kinh nghiệm.
- `cv-2.docx`: JavaScript, HTML, CSS; ghi rõ 1 năm kinh nghiệm.
- `cv-3.docx`: Python, SQL; không ghi số năm kinh nghiệm.
- `sai-dinh-dang.txt`, `tep-hong.pdf`, `tep-rong.docx`: tệp cố ý không hợp lệ để thử validation.

Mở `accounts.json` trên máy để lấy mật khẩu. Không đưa tệp mật khẩu vào Git hoặc báo cáo công khai.

## Tài khoản

| Email | Dùng để test |
|---|---|
| qa-company-a@recruitai.test | Công ty A, đã xác minh; nhận 3 CV vào tin Backend chính |
| qa-company-b@recruitai.test | Công ty B, đã xác minh; sở hữu tin Frontend và đợt xét riêng |
| qa-company-pending@recruitai.test | Công ty C chờ xác minh; thử lưu nháp, chặn đăng công khai, tải giấy xác minh |
| qa-candidate-a@recruitai.test | Nguyễn An; CV .NET, có việc đã lưu và thông báo mẫu |
| qa-candidate-b@recruitai.test | Trần Bình; CV Frontend, ứng tuyển cả A và B |
| qa-candidate-c@recruitai.test | Lê Chi; CV thiếu số năm kinh nghiệm, không ứng tuyển công ty B |
| qa-admin@recruitai.test | Kiểm tra truy cập trang Admin và chặn vai trò khác |

Hai công ty được đánh dấu Verified là điều kiện giả lập để test đăng tin, không phải đã được xác minh doanh nghiệp thật. Tài khoản Admin không chứng minh đã có chức năng duyệt: phải kiểm tra chức năng thực tế trên trang. Bộ này không bổ sung API quản trị.

## Test theo thứ tự

Dùng hai trình duyệt hoặc hai profile riêng khi thử phân quyền; hai tab cùng trình duyệt thường dùng chung cookie. Ghi kết quả thực tế Pass/Fail và ảnh lỗi, không đánh dấu trước.

| Bước | Tài khoản và thao tác | Kết quả cần kiểm tra |
|---|---|---|
| 1 | Đăng nhập lần lượt A công ty, A ứng viên, Admin; thử sai mật khẩu rồi đăng xuất | Đúng vai trò; sai mật khẩu bị từ chối; trang riêng yêu cầu đăng nhập lại |
| 2 | A ứng viên mở `/Recruiter`, `/Matching`, `/Admin`; A công ty mở `/Candidate`, `/Admin` | Không truy cập được trang trái vai trò; API cũng phải chặn |
| 3 | A ứng viên sửa hồ sơ, tải `cv-1.docx`, xem trước và tải xuống | Đúng nội dung tiếng Việt, lưu lại sau refresh; CV mới có ID riêng |
| 4 | A ứng viên tải ba tệp lỗi | Bị từ chối, không tạo CV thành công giả; thử thêm tệp trên 10 MiB tự chuẩn bị |
| 5 | Khách tìm `[QA]`; lọc Hà Nội/Hồ Chí Minh, tìm Backend/Frontend | Có 3 tin Published còn hạn; bản nháp, tin đóng và hết hạn không nằm trong danh sách đang tuyển |
| 6 | A ứng viên mở việc đã lưu, bỏ lưu rồi lưu lại tin Frontend của B | Danh sách được cập nhật và lưu qua refresh |
| 7 | A ứng viên nộp tin `[QA] Backend .NET - thử nộp mới` bằng CV của mình | Thành công lần đầu; lần hai bị chặn trùng; thử nộp tin đóng/hết hạn phải bị chặn |
| 8 | A công ty xem hồ sơ của tin Backend chính | Có An, Bình, Chi với các trạng thái ban đầu Submitted/Reviewing; xem được CV tương ứng |
| 9 | A công ty tạo/sửa tin nháp, đăng công khai, đóng tin, nhân bản | Dữ liệu và trạng thái đúng; nhập thiếu trường/lương đảo ngược phải báo lỗi |
| 10 | Công ty C lưu nháp rồi thử đăng công khai | Lưu nháp được; công ty chưa xác minh không đăng công khai được |
| 11 | Công ty C tải giấy xác minh PDF/PNG/JPG thử riêng | Có trạng thái chờ; file không hợp lệ bị chặn. Không dùng DOCX CV thay giấy xác minh |
| 12 | A công ty mở `/Matching`, chọn đúng JD Backend; đối chiếu cùng CV bằng TF-IDF, Sentence-BERT, Hybrid | AI phải đang chạy; có kết quả thật, phân biệt điểm tương đồng/kỹ năng/kinh nghiệm; không kỳ vọng điểm số cố định |
| 13 | A công ty mở `[QA] Đợt chờ chạy - A`, đưa vào hàng đợi | Có 3 CV, chạy tuần tự; đóng trang rồi mở lại vẫn theo dõi được; thử tạm dừng và chạy tiếp |
| 14 | Xem kết quả CV Chi bằng Hybrid mặc định | Khi không trích được kinh nghiệm và thành phần có trọng số: trạng thái chưa đủ dữ liệu, tổng null; không đổi thành 0 |
| 15 | Tải mẫu Excel từ web, điền 3 dòng bằng nội dung CV, import vào đợt mới | Đúng tên/email/nội dung; cột sai, dòng thiếu dữ liệu được báo lỗi; chỉ chạy AI sau khi kiểm tra JD |
| 16 | Mở lại đợt đã chạy, lọc và sắp xếp, tải Excel kết quả | Số hồ sơ, điểm, trạng thái khớp trên web; chưa chạy thì không có điểm giả |
| 17 | A công ty đổi trạng thái hồ sơ của An, gửi phản hồi; An xem thông báo | Đúng hồ sơ/người nhận; đánh dấu đã đọc được; thông báo mẫu có sẵn không được coi là do AI tạo |
| 18 | A ứng viên xóa CV vừa upload ở bước 3 chưa dùng ứng tuyển | Xóa được; không xóa CV gốc đang liên kết hồ sơ nếu hệ thống chặn |
| 19 | Khởi động lại web rồi mở lại hồ sơ và kết quả | Dữ liệu SQL, tệp và kết quả đã tạo vẫn còn |
| 20 | Tắt riêng AI theo cách bạn đang chạy, thử phân tích đợt mới rồi bật lại | Báo lỗi thật, không sinh điểm giả; chạy lại được khi AI sẵn sàng |

Các tin đóng/hết hạn, trạng thái Offered/Rejected và hai thông báo là dữ liệu dựng sẵn để test hiển thị; không chứng minh quy trình đã chạy. Chưa seed bất kỳ điểm AI, bằng chứng AI hoặc metrics nào.

## Phân quyền sở hữu dữ liệu

Lấy ID từ `manifest.json`. Với từng thao tác sửa/xóa trái quyền, kiểm tra chủ sở hữu vẫn thấy dữ liệu nguyên vẹn sau khi thử.

| Ca | Kết quả mong đợi |
|---|---|
| A ứng viên mở `/api/workspace/resumes/{CV-của-Chi}` | Bị từ chối; không tải được nội dung |
| A ứng viên mở chi tiết hồ sơ ứng tuyển của Bình | Bị từ chối |
| A công ty mở/sửa tin riêng của B qua API workspace | Bị từ chối; tin công khai vẫn được xem qua API jobs công khai |
| B công ty tải CV của Chi | Bị từ chối vì Chi không ứng tuyển B |
| B công ty tải CV của Bình | Được phép vì Bình ứng tuyển vào B |
| B công ty mở hoặc xuất Excel đợt xét A | Bị từ chối; lấy GUID đợt từ đường dẫn của A |
| Chưa đăng nhập gọi API riêng | 401; sai vai trò 403; dữ liệu ngoài quyền có thể 404 |

Không sửa ID ngẫu nhiên rồi kết luận đã test: luôn dùng ID có thật của tài khoản đối chứng. Dữ liệu xét CV đã lưu độc lập theo công ty; việc công ty có bản CV trong đợt upload không cho phép truy cập mọi CV riêng của ứng viên.

## Phiếu ghi kết quả

| Mã ca | Tài khoản | ID/đường dẫn | Thao tác | Mong đợi | Thực tế | Pass/Fail |
|---|---|---|---|---|---|---|
| TC-01 | | | | | | |

Sau 60 ngày, tin đang tuyển của bộ này sẽ hết hạn. Chạy lại seed không gia hạn; chỉnh tin bằng UI nếu cần. Đăng ký mới phải dùng email chưa có trong bộ QA. Bộ dữ liệu nhỏ không kiểm tra phân trang/tải lớn, hiệu năng, hoặc chất lượng mô hình trên tập độc lập.
