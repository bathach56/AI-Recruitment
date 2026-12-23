# Chạy web local

Thực hiện tại thư mục gốc dự án. Muốn bắt đầu đọc tài liệu, xem [mục lục](README.md).

Nếu đây là lần chạy đầu tiên sau khi cập nhật từ cấu trúc cũ, tạo môi trường
Python trong `ai-service/.venv` và tải model theo [README ở gốc dự án](../README.md).

## Mở và dừng

Nhấp đúp **MO_WEB_LOCAL.cmd**, hoặc chạy:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\Start-Local.ps1
```

- Web: **http://localhost:5132**.
- Kiểm tra AI: **http://127.0.0.1:8000/health**.
- Đăng nhập: [danh sách tài khoản](ACCOUNTS.md); mật khẩu nằm trong tệp riêng cục bộ được liên kết ở đó.

Script biên dịch nếu cần, mở dịch vụ ẩn và dùng lại dịch vụ đang chạy. `ExecutionPolicy Bypass` chỉ áp dụng cho tiến trình PowerShell vừa mở, không đổi chính sách toàn máy.

```powershell
# Dừng đúng các dịch vụ do script mở
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\Stop-Local.ps1
```

Sau khi sửa mã: dừng rồi mở lại để nạp bản mới. Không tự tắt tiến trình khác đang chiếm cổng.

Tùy chọn Start-Local: `-NoBrowser` không mở trình duyệt; `-WebOnly` chỉ mở web; `-SkipBuild` dùng bản build đã có. Web vẫn dùng được dữ liệu SQL khi AI tắt, nhưng chưa xét CV mới.

## Chạy thủ công khi script gặp lỗi

Mở hai cửa sổ PowerShell ở gốc dự án:

```powershell
# Cửa sổ 1: web
 dotnet run --project .\webAI\webAI.csproj --no-launch-profile -- --urls http://localhost:5132 --environment Development
```

```powershell
# Cửa sổ 2: AI
Set-Location '.\ai-service'
& '.\.venv\Scripts\python.exe' -m uvicorn api:app --host 127.0.0.1 --port 8000
```

Giữ hai cửa sổ mở; nhấn Ctrl+C để dừng từng dịch vụ.

## Chọn mô hình SBERT

AI Service ưu tiên đường dẫn trong `RECRUITMENT_SBERT_MODEL`. Khi biến này trống, dịch vụ dùng `ai-service/.cache/sbert-resume-fit-v2` nếu có thư mục này. Máy chỉ cài mô hình gốc vẫn dùng `ai-service/.cache/sbert`. Nếu thư mục đã chọn bị lỗi, dịch vụ báo lỗi khởi tạo.

Nhánh `Ai_RecruitmentV1.4` đi kèm SBERT đã tinh chỉnh ở epoch 3. Từ thư mục gốc của bản clone, dùng Git LFS để tải trọng số trước khi khởi động AI.

```powershell
git lfs install --local
git lfs pull
Get-FileHash ai-service/.cache/sbert-resume-fit-v2/model.safetensors -Algorithm SHA256
```

SHA-256 của trọng số là `086c45d6c414c613c4dafcbe7f40e69c575750fb2ef46d3fbccb15e7200c52f4`. Các thư mục huấn luyện trong `research/runs` vẫn nằm ngoài Git.

Để dùng lại bản gốc, đặt `$env:RECRUITMENT_SBERT_MODEL = (Resolve-Path 'ai-service/.cache/sbert').Path` tại gốc dự án trước khi mở lại dịch vụ trong cùng cửa sổ PowerShell.

Sentence-BERT và phần ngữ nghĩa của Hybrid cùng dùng mô hình đã chọn. Khi gọi `/api/ai/match` với `model_type` là `Sentence-BERT`, bản cải tiến trả về `explanation.experiment` là `resume-fit-v2` và `explanation.epochs` là 3. Với Hybrid, xem trong `explanation.semantic`. Macro F1 44,03% đo phân loại ba nhãn trên tập kiểm thử tiếng Anh. Web tiếp tục tính điểm tương đồng cho từng cặp CV–JD.

## Điều kiện và dữ liệu

Cần Windows, .NET SDK 10, SQL Server LocalDB với `AIRecruitmentDb`, môi trường Python và mô hình ở `ai-service/.cache/sbert`. Cài môi trường/mô hình trên máy mới theo [README dự án](../README.md); không sao chép `.venv` rồi mặc định sẽ chạy.

Tài khoản, JD, CV nhị phân và kết quả được lưu trong SQL. Không cần tạo lại bộ mẫu khi mở web. **Không chạy lệnh reset dữ liệu để sửa lỗi khởi động.** Xem [bộ test 5 lĩnh vực](BO_TEST_5_LINH_VUC.md).

Đợt xét chạy ở máy chủ; đóng trình duyệt không hủy. Tắt web sẽ giữ hàng đợi trong SQL; sau sự cố giữa một CV có thể chờ lease 5 phút mới nhận lại. Trạng thái lỗi không được thay bằng điểm giả.

## Lỗi thường gặp và sao lưu

| Hiện tượng | Kiểm tra |
|---|---|
| Web không mở | `.local-run/web.stderr.log`, SQL LocalDB, SDK và cổng 5132 |
| Web mở nhưng AI lỗi | `.local-run/ai.stderr.log`, Python, mô hình và cổng 8000; nếu AI mở thủ công, xem cửa sổ chạy AI |
| Sau sửa mã vẫn thấy bản cũ | Dừng và khởi động lại, rồi Ctrl+F5 |
| Chuyển máy không thấy CV | Phục hồi bản SQL có bảng `Documents`; kiểm tra chuỗi kết nối |

Sao lưu sau khi đã có bản build:

```powershell
Push-Location .\webAI
dotnet ..\.local-run\web\webAI.dll --backup-database
Pop-Location
```

Bản `.bak` nằm trong `webAI/App_Data/backups`, có cả tài liệu SQL và được kiểm tra bằng CHECKSUM/VERIFYONLY. Tệp chứa dữ liệu riêng, không đưa lên Git. VERIFYONLY không thay thế thử khôi phục thật trên máy dự phòng.

Cài máy dự phòng, chuyển tài liệu cũ, thử restore và chạy trên database phục hồi: [sổ tay chi tiết](reference/RUNBOOK_LOCAL_DAY_DU.md).
