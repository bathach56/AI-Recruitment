# Kiểm tra matching PDF ngày 18/11/2026

Nguồn: `data/sample_cvs/drive-download-20261118T015538Z-1-001`, 37 PDF. Kiểm tra chức năng, không phải đánh giá accuracy hoặc chất lượng xếp hạng.

## Nguyên nhân và bản sửa

19 tệp bắt đầu bằng byte xuống dòng trước `%PDF-`. Kiểm tra cũ trong .NET và Python yêu cầu chữ ký PDF ở byte đầu tiên nên từ chối các tệp này. Đã cho phép khoảng trắng ASCII ở đầu trong phạm vi 1.024 byte; vẫn từ chối tiền tố nhị phân/HTML, giữ kiểm tra kích thước, dấu kết thúc PDF ở lớp lưu trữ và kiểm tra bằng parser thực. Không sửa hay ghi đè các CV gốc.

Thông báo từ chối tệp khi tạo đợt matching đã được bổ sung tên tệp để tìm lỗi trong nhóm tải lên.

## Kết quả thực chạy

- .NET: 37/37 vượt qua kiểm tra định dạng/kích thước dùng bởi kho tài liệu; trước bản sửa có 19 tệp bị từ chối do chữ ký đầu tệp.
- Parser Python: 35 đọc được văn bản, 2 trả mã `no_text`.
- Gửi multipart đến `/api/ai/match-file` bằng FastAPI TestClient với mô hình local thật, dùng JD `data/development_v1/jds/JOB_001.txt`:
  - TF-IDF: 35 HTTP 200, có điểm.
  - Sentence-BERT: 35 HTTP 200, có điểm.
  - Hybrid: 35 HTTP 200, trạng thái `incomplete`, thiếu `experience_score`; không tự tạo điểm tổng.
  - Hai tệp không có văn bản trả HTTP 422 cho cả ba phương pháp.
- 9 kiểm tra parser đạt, 65 kiểm tra frontend đạt. Build web đạt, không warning/error.

Hai tệp cần OCR hoặc bản PDF có lớp văn bản:

1. `CV_LeDinhBac - 0245- Lê Đình Bắc.pdf`
2. `Huynh-Quoc-Nam-CV - 0487_Huỳnh Quốc Nam.pdf`

Kết quả chi tiết gồm hash nguồn, JD, cấu hình, điểm thực và thời gian nằm trong `.local-run/sample-cv-matching.json`; không chứa toàn bộ văn bản CV. Đây là tệp local, không đưa vào Git. Không kiểm tra lại phần lưu batch trên SQL/luồng trình duyệt HTTPS trong lượt này; đã kiểm tra cổng định dạng .NET và endpoint matching Python riêng biệt.

## Chạy lại

```powershell
dotnet run --project tests/PdfUploadChecks/PdfUploadChecks.csproj -- data/sample_cvs/drive-download-20261118T015538Z-1-001
& '.\backend test\.venv\Scripts\python.exe' -m unittest discover -s 'backend test/tests' -p test_parser.py -v
& '.\backend test\.venv\Scripts\python.exe' tools/Test-SampleCvMatching.py data/sample_cvs/drive-download-20261118T015538Z-1-001
```

Sau khi cập nhật: dừng và chạy lại cả web .NET trong Visual Studio và dịch vụ Python để nạp bản sửa ở cả hai phía. Với hai PDF cần OCR, hiện có thể thử chức năng bằng bản Word/PDF có văn bản hoặc nhập văn bản CV; không chỉ đổi đuôi tệp.
