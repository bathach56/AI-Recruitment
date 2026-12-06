# Backend matching thật — chạy local

## Khởi động

Chạy từ gốc project, mở hai terminal:

```powershell
# Terminal 1: API dùng đúng lõi đã kiểm thử; model nạp một lần khi khởi động
& './ai-service/.venv/Scripts/python.exe' -m uvicorn api:app --app-dir 'ai-service' --host 127.0.0.1 --port 8000

# Terminal 2: ASP.NET
dotnet run --project webAI --no-launch-profile --urls http://127.0.0.1:5000
```

Dịch vụ dùng các module tại `ai-service/core`. API benchmark trả HTTP 409.
Để đánh giá mô hình trên dữ liệu có nhãn, dùng các script trong `research/`.

ASP.NET dùng cấu hình `AiService:BaseUrl` (biến môi trường `AiService__BaseUrl`),
mặc định `http://127.0.0.1:8000`; timeout gọi AI là 60 giây.

## Contract

- `GET /api/matching/health`: 200 khi Python sẵn sàng, 503 khi không kết nối được.
- `POST /api/matching/analyze`: JSON văn bản CV/JD.
- `POST /api/matching/analyze-file`: multipart, trường `file` là PDF/DOCX tối đa
  10 MiB, trường `request_json` chứa JSON mô tả JD/cấu hình như dưới đây.

```json
{
  "cv_text": "Python\nTotal experience: 5 years",
  "job_description": "Python developer",
  "required_skills": ["Python"],
  "nice_to_have_skills": [],
  "job_experience_years_required": 3,
  "model_type": "Hybrid",
  "weights": {"semantic_weight": 0.5, "skill_weight": 0.3, "experience_weight": 0.2}
}
```

Upload dùng nội dung file và bỏ qua `cv_text`. `cv_skills` và
`cv_experience_years` từ caller không được dùng để chấm; phải trích bằng chứng
từ CV. `job_description` là chính văn bản đầu vào semantic, không tự ghép thêm
trường để tránh thay đổi đầu vào âm thầm. Hỗ trợ đúng tên `TF-IDF`,
`Sentence-BERT`, `Hybrid`; tên khác trả 422.

Response có `model_used`, `overall_score`, `breakdown`, `status`,
`processing_time_ms` và `explanation` giữ cấu hình, bằng chứng, vector hoặc
feature contributions. Upload còn trả `document` chứa thông tin parser/hash.
`overall_score=null` với `status=incomplete` là xử lý thành công nhưng thiếu dữ
liệu để chấm tổng; frontend phải hiển thị chưa đủ dữ liệu. Không hiển thị 0%.
Các object legacy `skill_analysis`, `experience_analysis`, `ai_recommendation`
có thể null; giao diện matching mới phải dùng bằng chứng trong `explanation`.

Lỗi: 413 quá dung lượng, 415 sai loại file, 422 input không hợp lệ, 503 AI
không sẵn sàng/bận/lỗi inference, 504 timeout tại ASP.NET. Không trả stack trace
hoặc điểm fallback. Inference được giới hạn một tác vụ mỗi process; yêu cầu
đồng thời bị từ chối 503 để client chủ động thử lại.

## Kiểm tra

```powershell
dotnet build webAI/webAI.csproj --no-restore
& './ai-service/.venv/Scripts/python.exe' -m unittest discover -s 'ai-service/tests' -v
& './ai-service/.venv/Scripts/python.exe' 'ai-service/scripts/smoke_backend.py'
```

Smoke test mở cổng loopback 18000/18001 và kiểm tra quyền truy cập ẩn danh.
Đặt `SMOKE_RECRUITER_EMAIL` và `SMOKE_RECRUITER_PASSWORD` cho tài khoản
Recruiter thử nghiệm đã có trong SQL Server để chạy thêm các bước đối chiếu
điểm, upload DOCX, kiểm tra dữ liệu thiếu, model sai và mất kết nối Python.
Script tự dừng các tiến trình do nó tạo. Kết quả nằm ở `.local-run/backend_smoke.json`.

## Tích hợp với ứng dụng tuyển dụng

ASP.NET xác thực người dùng, kiểm tra quyền Recruiter khi gọi API so khớp và
lưu kết quả của các đợt xét CV vào SQL Server. Dịch vụ Python chỉ cần truy cập
được từ ASP.NET. Xem [hướng dẫn cho nhà tuyển dụng](../docs/RECRUITER_WORKFLOW.md)
để thử quy trình trên web.

Smoke test xác nhận hoạt động của các endpoint. Số liệu Precision, Recall và
F1 phải đến từ thí nghiệm riêng trên dữ liệu có nhãn đã duyệt.
