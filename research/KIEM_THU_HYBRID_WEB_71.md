# Kiểm thử ngưỡng Hybrid trên web

Ngày 23/12/2026, dự án AI Recruitment V1.3. Xem [thử nghiệm chọn ngưỡng](NHAT_KY_NGUONG_HYBRID.md) để biết lý do dùng 71.

## Đối chiếu đủ 38 cặp trên Microsoft Edge

Qua 8 đợt tải DOCX trên Edge, 38/38 cặp giữ nguyên nhãn ở ngưỡng 71 so với lần chạy bằng văn bản gốc. Có 11 cặp đạt và 27 cặp dưới ngưỡng. Chỉ 2/38 điểm số khớp trong sai số 0,00001. Độ lệch tuyệt đối trung bình là 3,14 điểm. Khi dùng cùng cấu hình JD của web, CV văn bản và DOCX cho điểm khớp cả 38 cặp. Các phép đối chứng ghi nhận chênh lệch ở bước ghép JD và xử lý kỹ năng ưu tiên. F1 theo nhãn nháp giữ nguyên ở 80% trên validation và 100% trên test. Tỷ lệ nhất quán 38/38 không đo độ chính xác tuyển dụng.

[Báo cáo và phép đối chứng](runs/vi_hybrid_browser_38_01/README.md) · [Bảng từng cặp](runs/vi_hybrid_browser_38_01/comparison.csv) · [Gói log và ảnh](runs/vi_hybrid_browser_38_01/Hybrid_38_Edge.zip)

## Quy tắc áp dụng

- Web so sánh điểm tổng chưa làm tròn với `HybridAssessment.Cutoff` trong `webAI/Models/MatchingModels.cs`. Từ 71/100 trở lên hiển thị “Đạt ngưỡng 71”, còn lại hiển thị “Dưới ngưỡng 71”. Quy tắc áp dụng cho Hybrid, kể cả khi HR điều chỉnh điểm. Mốc này được thử nghiệm với trọng số mặc định 50% ngữ nghĩa, 30% kỹ năng và 20% kinh nghiệm. Chưa kiểm chứng mốc này với trọng số tùy chỉnh.
- Không gán nhãn cho TF-IDF, Sentence-BERT, hồ sơ chưa có điểm tổng hoặc trường hợp tạm thay kinh nghiệm thiếu bằng 0. Khi có điểm kinh nghiệm do AI tính nhưng cần HR xác nhận, web vẫn giữ thông báo chờ HR.
- Bảng kết quả, cửa sổ xem bằng chứng và bản xuất Excel dùng điểm hiện hành. Mở lại đợt cũ sẽ thấy nhãn theo mốc hiện tại nếu có thông tin mô hình. Điểm lưu và thứ hạng không đổi. Hệ thống không tự ẩn hồ sơ dưới ngưỡng và không đưa ra quyết định tuyển dụng.
- Controller đối chiếu văn bản và tệp trả `hybrid_assessment` khi có điểm Hybrid. API đợt xét có `hybridAssessment` trên từng dòng. Các trường gồm `threshold`, `meetsThreshold` và `label`. Ngưỡng nằm ở web, giữ nguyên cách tính điểm trong dịch vụ Python.

## Nhật ký thực hiện

Thư mục cục bộ `research/runs/vi_hybrid_web_71_01` chứa log. Lần biên dịch đầu trong môi trường giới hạn bị chặn tải NuGet. Sau khi khôi phục gói, web biên dịch thành công, 0 lỗi và 0 cảnh báo. Có 79/79 kiểm thử JavaScript đạt. Kiểm thử SQL LocalDB chạy trong giao dịch hoàn tác, xác nhận đổi điểm từ 70 lên 71 cập nhật nhãn trong kết quả và Excel. Điểm 70,999 nằm dưới ngưỡng. Điểm 71 và 71,001 đạt ngưỡng. Các số sát biên chỉ là dữ liệu kiểm thử chức năng.

Chương trình kiểm thử gọi `MatchingController` trực tiếp, qua `AiMatchingService` đến API Python thật trên cổng tạm tại 127.0.0.1. Kiểm tra thêm tệp DOCX, trường hợp thiếu dữ liệu, TF-IDF và SBERT. Giao diện ở bước này được kiểm tra bằng Node với DOM mô phỏng.

Trong [lần kiểm thử riêng trên Microsoft Edge](runs/vi_hybrid_browser_71_01/README.md), tài khoản nhà tuyển dụng đã đăng nhập, tải hai CV tiếng Việt dạng DOCX và chấm lại điểm kinh nghiệm. Bảng và chi tiết hiển thị đúng cả ba mốc 70, 70,999 và 71. Sau khi tải lại, bộ lọc từ 71 giữ đúng hồ sơ có 71 điểm. Sáu dòng trong ba tệp Excel khớp với kết quả trên web. [Tải gói log, ảnh và mã kiểm thử](runs/vi_hybrid_browser_71_01/Hybrid_71_Edge.zip).

Dùng đúng 38 cặp tiếng Việt của `bilingual_pilot_v1` và `annotation_trial_20_vi_v1`, SBERT resume-fit-v2 epoch 3, CPU, tiền xử lý text-features-v1 và trọng số mặc định. Điểm của 38 cặp khớp kết quả cũ trong sai số 0,00001 điểm. Có 11 cặp đạt và 27 cặp dưới mốc. Mỗi lượt gọi controller mất trung bình 183,14 ms, chưa gồm trình duyệt hoặc thời gian khởi động. Chỉ số tính cho lớp 1 với nhãn nháp của AI, loại 2 cặp chưa rõ.

| Tập | Số cặp | TP | FP | TN | FN | Precision | Recall | F1 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Chọn ngưỡng | 17 | 4 | 2 | 11 | 0 | 66,67% | 100% | 80% |
| Đối chiếu | 19 | 5 | 0 | 14 | 0 | 100% | 100% | 100% |

**Giới hạn.** Đây là phép kiểm tra tích hợp trên mẫu giả lập đã xem trước. Kết quả 19/19 chỉ phản ánh mức trùng nhãn AI trên bộ nhỏ. Cần đánh giá độc lập trên CV mới trước khi suy rộng.

## Chạy lại

Đặt mã kiểm thử trong ZIP vào đúng thư mục `.cache/WebHybridCheck` tại gốc dự án. Giữ môi trường Python, model và tệp `research/runs/vi_hybrid_threshold_01/thresholds/decisions.csv` theo lần chạy trước. Kiểm thử SQL cần LocalDB có dữ liệu demo. Chạy từ thư mục gốc với thư mục log mới.

```powershell
dotnet build webAI/webAI.csproj
node --test webAI/tests/*.test.cjs
dotnet run --project tests/CvReviewChecks/CvReviewChecks.csproj
dotnet build .cache/WebHybridCheck/WebHybridCheck.csproj
$env:HF_HUB_OFFLINE='1'
$env:OMP_NUM_THREADS='2'
$out='research/runs/vi_hybrid_web_71_repeat'
New-Item -ItemType Directory -Path $out -ErrorAction Stop
& ./ai-service/.venv/Scripts/python.exe -B -X utf8 .cache/WebHybridCheck/run.py $out
```

`web_scores.csv` ghi mã cặp, nguồn dữ liệu, điểm gốc, ngưỡng, nhãn hiển thị và thời gian. `web_summary.json` tổng hợp các chỉ số, ma trận theo thứ tự TN, FP, FN, TP. Các tệp .log ghi kết quả biên dịch, kiểm thử giao diện, cơ sở dữ liệu và controller.
