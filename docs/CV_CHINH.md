# CV chính và gợi ý việc làm

## Cách dùng

1. Đăng nhập ứng viên, mở **Hồ sơ & CV → Tạo CV mới**.
2. Tải một hoặc nhiều PDF/Word `.docx` (tối đa 10 MiB/tệp, 20 tệp/lần), hoặc nhập thông tin rồi chọn **Lưu CV vào tài khoản**. CV nhập tay được tạo thành Word để dùng chung với luồng ứng tuyển hiện có. Có thể xem trước và in PDF như trước.
3. Mở **CV của tôi**, chọn một CV trong danh sách để xem nội dung. PDF hiển thị bằng trình xem của trình duyệt; DOCX hiển thị văn bản, có thể tải tệp gốc để xem bố cục/hình ảnh.
4. Chọn **Chọn làm CV chính**. Mỗi ứng viên có tối đa một CV chính, được lưu trong SQL. Tải CV mới không tự thay lựa chọn này.
5. Về trang chủ. **Phù hợp CV chính** hiển thị tin còn hạn, đang tuyển, không phải tin minh họa, có ít nhất một kỹ năng yêu cầu xuất hiện trong CV. Có thể chuyển về **Mới nhất** để xem tất cả và kết hợp các bộ lọc địa điểm, lương, ngành nghề.

## Giới hạn rõ ràng

- Gợi ý hiện dựa trên kỹ năng khai báo trong tin tuyển dụng: ưu tiên tỷ lệ kỹ năng trùng, sau đó số kỹ năng trùng. Đây là gợi ý dựa trên từ khóa, chưa phải đánh giá ngữ nghĩa, kinh nghiệm hay quyết định tuyển dụng; không phải chỉ số accuracy.
- Không gọi Gemini để gợi ý. DOCX đọc tại backend .NET, PDF dùng endpoint trích xuất của dịch vụ Python đang có.
- PDF scan dùng OCR tiếng Việt và tiếng Anh trên máy khi đã cài dữ liệu ngôn ngữ. Nếu trích xuất thất bại hoặc dịch vụ Python không chạy, giao diện hiển thị lỗi.
- Word `.doc` cần chuyển thành `.docx` trước khi tải lên.
- Xóa CV chính không tự chọn một CV khác. CV đã dùng để ứng tuyển vẫn không được xóa theo quy tắc hiện có.
- Nội dung biểu mẫu chưa lưu sẽ mất khi rời trang.

## Cập nhật và kiểm tra

Dừng và chạy lại web để cập nhật cột `Resumes.IsPrimary` cùng chỉ mục duy nhất có điều kiện. Đây là cập nhật bổ sung theo cơ chế hiện có của dự án; không xóa dữ liệu.

```powershell
dotnet build tests/ResumeChecks/ResumeChecks.csproj -o .local-run/primary-resume-tests
dotnet .local-run/primary-resume-tests/ResumeChecks.dll
# Khi LocalDB hoạt động: kiểm tra lựa chọn CV chính và quyền sở hữu bằng dữ liệu riêng được dọn sau khi chạy.
dotnet .local-run/primary-resume-tests/ResumeChecks.dll --sql
node --test webAI/tests/*.test.cjs
```

Kiểm tra thủ công: tải hai CV khác kỹ năng, chọn CV A làm chính, xem nội dung và gợi ý trang chủ; đổi sang B rồi mở lại trang chủ; kiểm tra một tệp sai định dạng trong nhóm tải lên không làm mất các tệp đã tải thành công; thử chọn CV của tài khoản khác qua API phải bị từ chối.
