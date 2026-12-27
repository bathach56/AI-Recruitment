# AI Recruitment

**Nghiên cứu và xây dựng nền tảng tuyển dụng thông minh ứng dụng AI**

AI Recruitment giúp nhà tuyển dụng đối chiếu hồ sơ ứng viên (CV) với mô tả công việc (JD). Người dùng có thể xem điểm ngữ nghĩa, kỹ năng còn thiếu và bằng chứng về kinh nghiệm trước khi quyết định hồ sơ nào cần xem xét thêm. Nhà tuyển dụng đưa ra quyết định cuối cùng.

**Phiên bản 1.4** · [Mã nguồn dùng trong báo cáo](https://github.com/bathach56/AI-Recruitment/tree/2fbde51433d53e23998e96f67dfc77038b211158) · [Hướng dẫn sử dụng](docs/README.md) · [Quy trình xét CV và xuất Excel](docs/CHON_DOT_VA_XEM_CV.md)

## Đối chiếu kết quả trong báo cáo

| Nội dung | Kết quả đã ghi nhận | Tài liệu kiểm chứng |
| --- | --- | --- |
| Tinh chỉnh SBERT, Bảng 3.3 | Trên cùng 216 cặp tiếng Anh, Macro-F1 ba lớp tăng từ 38,30% lên 44,03%. Số cặp phân loại đúng tăng từ 84 lên 99. | [So sánh bốn cấu hình](research/NHAT_KY_CROSS_ENCODER.md) |
| Ngưỡng Hybrid, Bảng 3.5 | Trên 17 cặp chọn ngưỡng, hạ ngưỡng từ 86 xuống 71 giúp tìm đủ 4 thay vì 3 cặp phù hợp, đồng thời nhận nhầm thêm 2 cặp. | [So sánh hai ngưỡng](research/NHAT_KY_NGUONG_HYBRID.md) |
| Tính nhất quán, Bảng 3.8 | Sau khi chuẩn hóa JD, điểm của 38/38 cặp tiếng Việt khớp giữa dịch vụ AI, giao diện và Excel. Phép thử này kiểm tra cách tính và hiển thị điểm. | [Kiểm tra trước và sau chuẩn hóa](research/NHAT_KY_CHUAN_HOA_JD.md) |

**Giới hạn đánh giá.** AI gán nhãn sơ bộ cho 38 cặp tiếng Việt mô phỏng. Nhóm loại hai cặp chưa đủ căn cứ khi tính F1. Kết quả trên 19 cặp đối chiếu đã ảnh hưởng đến việc chọn ngưỡng 71. Vì vậy, cần kiểm chứng lại ngưỡng trên dữ liệu mới do người chấm độc lập đánh giá.

**Giới hạn đọc CV.** Trong phép thử ở Bảng 3.1, hệ thống trích đúng tổng số năm kinh nghiệm ở 36/84 CV DOCX có ghi tổng. Hệ thống đọc được văn bản của 37/37 CV PDF nhưng chưa trích được tổng số năm từ các hồ sơ này. Khi thiếu dữ liệu, nhà tuyển dụng cần kiểm tra CV gốc.

## Từ hồ sơ đến kết quả

1. Ứng dụng [ASP.NET Core và Razor Pages](webAI/) quản lý tin tuyển dụng, đơn ứng tuyển và quyền truy cập. [Dịch vụ kết nối](webAI/Services/AiMatchingService.cs) chuyển yêu cầu phân tích sang [API Python](ai-service/api.py). SQL Server lưu dữ liệu nghiệp vụ và kết quả.
2. [Bộ đọc tài liệu](ai-service/core/document_parser.py) trích văn bản từ PDF hoặc DOCX. [TF-IDF](ai-service/core/tfidf_baseline.py) so sánh từ ngữ, còn [Sentence-BERT](ai-service/core/sbert_baseline.py) so sánh ngữ nghĩa bằng cosine.
3. [Hybrid](ai-service/core/hybrid.py) kết hợp ngữ nghĩa, kỹ năng và kinh nghiệm với trọng số mặc định 50%, 30% và 20%. [Ứng dụng web](webAI/Models/MatchingModels.cs) so sánh điểm Hybrid chưa làm tròn với ngưỡng 71. Điểm này không biểu thị xác suất trúng tuyển.

## Chạy phiên bản 1.4 trên Windows

Cần Git LFS, Python 3.14, .NET SDK 10 và SQL Server LocalDB. Các lệnh sau chạy từ thư mục gốc trên nhánh `Ai_RecruitmentV1.4`.

```powershell
git lfs install --local
git lfs pull
python -m venv ai-service/.venv
& './ai-service/.venv/Scripts/python.exe' -m pip install -r ai-service/requirements-lock.txt
dotnet restore webAI/webAI.csproj
```

Trọng số SBERT đã tinh chỉnh ở lượt học thứ 3 được lưu qua Git LFS. Xem [cách kiểm tra trọng số và chọn mô hình](docs/CHAY_LOCAL.md#chọn-mô-hình-sbert). Script [download_sbert.py](ai-service/scripts/download_sbert.py) tải mô hình gốc để đối chiếu.

Để chạy lại bộ dữ liệu demo, cần có cơ sở dữ liệu `AIRecruitmentDb` trên máy. Bản sao lưu SQL và mật khẩu đăng nhập được quản lý riêng. Xem [hướng dẫn khôi phục và kiểm tra máy mới](docs/reference/RUNBOOK_LOCAL_DAY_DU.md).

Mở [MO_WEB_LOCAL.cmd](MO_WEB_LOCAL.cmd), sau đó truy cập [ứng dụng](http://localhost:5132) và kiểm tra [trạng thái dịch vụ AI](http://127.0.0.1:8000/health). Xem [hướng dẫn chạy, dừng và xử lý lỗi](docs/CHAY_LOCAL.md).

## Kiểm tra và tái lập

Kiểm tra cách tính điểm Hybrid bằng các ca kiểm thử có sẵn, không cần mở giao diện web.

```powershell
& './ai-service/.venv/Scripts/python.exe' -m unittest discover -s ai-service/tests -p 'test_hybrid.py'
```

- [Nguồn dữ liệu và giới hạn sử dụng](research/RESUME_JOB_FIT_DATA_AUDIT.md)
- [Cách chia tập và tinh chỉnh SBERT](research/TRAINING_SBERT.md)
- [So sánh ba phương pháp trên dữ liệu tiếng Việt](research/NHAT_KY_BA_PHUONG_PHAP_VI.md)
- [Kiểm thử ngưỡng 71 trên web và Excel](research/KIEM_THU_HYBRID_WEB_71.md)

Dữ liệu huấn luyện gốc và thư mục kết quả cục bộ `research/runs/` nằm ngoài Git. Các nhật ký mô tả điều kiện của từng lần chạy.

## Thành viên

| Thành viên | Phần việc |
| --- | --- |
| Phạm Bá Thạch | Lập trình chính, backend, tinh chỉnh SBERT, thực nghiệm và tích hợp AI |
| Trần Phúc Thịnh | Phát triển giao diện chính, tích hợp API và kiểm thử |
| Hà Anh Khang | Khảo sát thực tế, phân tích nghiệp vụ, hỗ trợ giao diện và kiểm thử |

Đọc [hướng dẫn đóng góp](AGENTS.md) trước khi thay đổi mã nguồn.
