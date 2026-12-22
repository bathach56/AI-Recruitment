# Kết quả kiểm thử ngày 21/12/2026

## Kiểm thử lại chatbox sau khi người dùng báo đã kết nối AI

Đã bấm “Kiểm tra AI” bằng Computer Use trên tab `http://localhost:5132/` và gọi lại API bằng tài khoản QA riêng.

- `/health` của Python trả HTTP 200 với trạng thái healthy và ba mô hình matching.
- `/api/interview/status` của web và `/api/ai/interview/status` của Python cùng trả `ready=false`, `model=null`.
- Tạo phiên chat QA thành công. Gửi một câu hỏi chung về chuẩn bị phỏng vấn Python với đồng ý chia sẻ trả HTTP 503.
- Đọc lại phiên xác nhận không có lượt trả lời được lưu và `busy=false`.
- Tab cũ `https://localhost:7239/Candidate?tab=applications` hiển thị `Failed to fetch`. Kiểm tra cổng xác nhận 5132 và 8000 đang lắng nghe, 7239 không lắng nghe tại thời điểm thử.

Chưa kiểm chứng được hội thoại thành công hoặc ngữ cảnh nhiều lượt. Đã hỏi người dùng URL của phiên đang báo kết nối để tiếp tục đúng môi trường. Lượt này tạo thêm một phiên chat QA rỗng, không gửi CV sang Gemini và không đổi cấu hình/API key.

## Kết luận

Đã kiểm thử lại ứng dụng cục bộ, tập trung vào chat AI và matching. Chưa thể xác nhận toàn bộ tính năng hoạt động đầy đủ vì Gemini chưa sẵn sàng và OCR thiếu dữ liệu ngôn ngữ.

Không sửa mã nguồn ứng dụng trong đợt kiểm thử này. Các thay đổi giao diện có sẵn được giữ nguyên.

## Môi trường và phương pháp

- Web chạy tại `http://localhost:5132`, Python AI tại cổng 8000, khởi động bằng `tools/Start-Local.ps1 -NoBrowser`.
- Computer Use kiểm tra trình duyệt Brave. Playwright CLI chạy Edge với phiên kiểm thử riêng.
- Chrome DevTools MCP không khởi chạy được do môi trường thiếu Chrome. Không tính công cụ này là đã kiểm thử thành công.
- Dùng tài khoản QA Candidate và Recruiter được tạo riêng, không đổi mật khẩu hoặc hồ sơ của người dùng hiện có.
- Dùng toàn bộ 37 PDF trong thư mục CV người dùng chỉ định. JD thử nghiệm là vị trí phát triển phần mềm với Python, JavaScript, SQL, Git và hai năm kinh nghiệm.
- Dùng các skill phù hợp với kiểm thử gồm Computer Use, Playwright, Superpowers và xác minh kết quả. Các skill Obsidian, thiết kế và tạo nội dung không phục vụ các ca này.

## Các kiểm tra đã chạy

| Nhóm | Kết quả thực tế |
|---|---|
| Build ASP.NET | Thành công, 0 lỗi và 0 cảnh báo |
| JavaScript unit tests | 78/78 đạt |
| Python unit tests | 85 ca được thu thập, 84 đạt, 1 bỏ qua do thiếu dữ liệu OCR |
| HTTP security integration | Đạt các assertion về header, CSRF, truy cập chưa đăng nhập và đăng ký vai trò Admin bị từ chối |
| Offline assets integration | Ca công khai đạt, ca Recruiter của bộ test này bị bỏ qua vì thiếu biến môi trường tài khoản |
| Workflow API | 40 kiểm tra đạt |
| Hybrid bổ sung | 7 kiểm tra đạt về validation, chấm kinh nghiệm, lưu lịch sử và tính tổng |
| UI | 9 trang/tab mở được, không ghi nhận lỗi JavaScript `pageerror` hoặc lỗi null từng xuất hiện trong ảnh |
| Bộ lọc kết quả | Cả 4 kiểm tra đạt sau khi chờ phản hồi tải dữ liệu |
| Mobile | Trang chủ ở 390 × 844 không tràn ngang |

Lượt kiểm tra bộ lọc đầu tiên đọc DOM trước khi yêu cầu tải dữ liệu hoàn tất nên báo sai. Sau khi bổ sung chờ phản hồi, lọc lỗi, lọc có điểm và ngưỡng điểm đều đạt. Không ghi nhận đây là lỗi ứng dụng.

### Phạm vi workflow đã xác minh

- Đăng nhập, đăng xuất và phiên bị thu hồi sau đăng xuất.
- Trang riêng chuyển khách sang đăng nhập, API riêng trả 401, vai trò sai bị chặn.
- Lưu hồ sơ ứng viên, tải PDF thật, xem trước, tải xuống và chọn CV chính.
- Từ chối tệp thực thi và PDF không hợp lệ.
- Recruiter không liên quan không tải được CV riêng của QA Candidate.
- Đọc danh sách hồ sơ ứng tuyển, việc đã lưu và thông báo của tài khoản QA.
- Tạo tin nháp, chặn công ty chưa xác minh đăng tin công khai.
- Tạo đợt TF-IDF chạy nền với 3 PDF, hoàn tất 3/3, xuất Excel trả 200 và có cấu trúc ZIP hợp lệ.
- QA Candidate không truy cập được đợt xét của Recruiter.
- Xem bảng kết quả, lọc trạng thái, lọc ngưỡng điểm và mở cửa sổ bằng chứng AI.

## Matching trên 37 PDF

Đã thực hiện 111 yêu cầu thật qua API ASP.NET, mỗi PDF chạy cả ba phương pháp.

| Phương pháp | Đọc được | Không xử lý được | Kết quả |
|---|---|---|---|
| TF-IDF | 32 | 5 | 32 kết quả có điểm |
| Sentence-BERT | 32 | 5 | 32 kết quả có điểm |
| Hybrid | 32 | 5 | 32 kết quả thiếu dữ liệu kinh nghiệm, tổng điểm null |

Tổng cộng 96 phản hồi HTTP 200 và 15 phản hồi HTTP 422. Các lỗi 422 thuộc cùng 5 PDF cần OCR. HTTP 200 của Hybrid có trạng thái chưa đủ dữ liệu và không được tính là đã có tổng điểm.

Đã kiểm thử thêm một đợt Hybrid gồm một PDF đọc được và một PDF cần OCR. Hai hồ sơ giữ trạng thái riêng biệt, lỗi của một hồ sơ không làm mất kết quả hồ sơ còn lại.

Với hồ sơ Hybrid đọc được, nhập điểm kinh nghiệm thử nghiệm 50 rồi sửa thành 75 đã lưu thành công. Các giá trị này là dữ liệu QA, không phải đánh giá ứng viên. Tổng điểm cập nhật đúng công thức trọng số 0,5 ngữ nghĩa + 0,3 kỹ năng + 0,2 kinh nghiệm. Hai lần chỉnh sửa được lưu trong lịch sử. Điểm -1 và 101 bị từ chối, lượt lưu dùng số phiên bản cũ bị chặn bằng HTTP 409.

Việc chưa tự suy ra số năm kinh nghiệm phù hợp với cơ chế yêu cầu rà soát bằng chứng hiện có. Không kết luận đây là lỗi mô hình. Chưa đánh giá độ chính xác trích xuất, chất lượng xếp hạng hoặc Precision/Recall/F1 vì không có nhãn ground truth cho JD thử nghiệm.

## Chat AI

### Những phần đã đạt

- Mở và đóng chatbox được.
- Khi dịch vụ không sẵn sàng, nút gửi bị vô hiệu hóa cả trước và sau khi chọn đồng ý chia sẻ.
- API tạo và đọc phiên chat được.
- Thiếu đồng ý chia sẻ trả HTTP 400, nội dung rỗng trả HTTP 400.
- Gửi câu hỏi khi Gemini không sẵn sàng trả HTTP 503.
- Sau lỗi không sinh câu trả lời giả và trạng thái bận được giải phóng.
- Xóa được phiên chat QA vừa tạo.

### Chưa kiểm thử được

Trạng thái dịch vụ trả `ready=false`. Giao diện hiển thị yêu cầu kiểm tra `GEMINI_API_KEY`, `GEMINI_MODEL`, kết nối và quyền API. Chưa xác định riêng từng nguyên nhân trong danh sách này.

Chưa xác minh hội thoại thành công, chất lượng câu trả lời, ngữ cảnh nhiều lượt, phản hồi dựa trên CV hoặc thời gian phản hồi thực tế của Gemini. Không gửi nội dung CV của người dùng sang Gemini trong đợt này.

## Vấn đề phát hiện

| Mức ưu tiên | Vấn đề | Bằng chứng và ảnh hưởng |
|---|---|---|
| Cao | Gemini chưa sẵn sàng | Chat trạng thái false, API trả 503, không thể hoàn thành luồng hỏi đáp thành công |
| Cao | OCR thiếu dữ liệu Việt/Anh | Python trả `ocr_unavailable` cho 5/37 PDF, 15 lượt matching không xử lý được |
| Vừa | Lỗi OCR bị thông báo quá chung ở tầng web | Python chỉ rõ thiếu OCR nhưng matching trực tiếp trả thông báo dữ liệu AI chưa hợp lệ, đợt xét chỉ nói AI không sẵn sàng hoặc không đọc được CV |
| Thấp | Favicon trả 404 | Ghi nhận ở trình duyệt, không cản luồng chính |

## Giới hạn phạm vi

- Chưa kiểm thử chức năng quản trị bằng tài khoản Admin hoặc đăng tin bằng công ty đã xác minh vì không có thông tin đăng nhập tương ứng.
- Chưa thực hiện ứng tuyển vào tin thật, gửi phản hồi cho người dùng khác hoặc gửi email bên ngoài.
- Chưa kiểm thử đầy đủ tạo CV từ biểu mẫu, DOCX qua UI, import Excel đầu vào, tải quá giới hạn, hủy/tạm dừng khi đang chạy, tải đồng thời, nhiều trình duyệt và khởi động lại để kiểm tra độ bền dữ liệu.
- Excel đã xác minh trả về workbook ZIP hợp lệ, chưa đối chiếu từng ô với bộ lọc hoặc mở bằng Excel desktop.
- Đọc được CV không đồng nghĩa mọi trường hoặc thứ tự văn bản nhiều cột đều chính xác. Giao diện có cảnh báo và bằng chứng để đối chiếu bản gốc.
- Các lỗi quyền sandbox ban đầu đã được chạy lại với quyền được cấp, không đưa vào danh sách lỗi ứng dụng.

## Dữ liệu kiểm thử và bằng chứng

Đã tạo 2 tài khoản QA, 1 tin tuyển dụng nháp, 1 CV trong tài khoản QA Candidate và 2 đợt xét chứa tổng cộng 5 bản PDF tải lên. Phiên chat QA đã xóa. Giữ các dữ liệu QA còn lại để tái hiện, không xóa dữ liệu có sẵn.

Bằng chứng cục bộ nằm trong `.local-run/qa-20261221/`, được Git bỏ qua.

- `matching-results.json` ghi đủ 111 lần chạy.
- `parser-errors.json` ghi 5 lỗi OCR.
- `workflow-results.json` ghi 40 kiểm tra API.
- `hybrid-batch-results.json` ghi kiểm tra chấm kinh nghiệm.
- `ui-results.log`, `review-filters.log` ghi kiểm tra giao diện.
- `review-results.png`, `hybrid-review.png` lưu ảnh kết quả.

Các tệp tài khoản và kết quả chi tiết có thể chứa dữ liệu cá nhân, chỉ giữ cục bộ. Không đưa chúng vào Git hoặc báo cáo công khai.

## Các lệnh kiểm chứng chính

```powershell
dotnet build webAI/webAI.csproj --no-restore -o "$env:TEMP/recruit-qa-build" -v:q
node --test webAI/tests/*.test.cjs
& './ai-service/.venv/Scripts/python.exe' -m unittest discover -s ai-service/tests -q
$env:SECURITY_TEST_URL='http://localhost:5132'
node webAI/tests/security-http.integration.cjs
```

Kết luận chỉ áp dụng cho các ca và môi trường đã nêu. Chưa có cơ sở xác nhận toàn bộ hệ thống đạt kiểm thử.
