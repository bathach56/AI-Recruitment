# Thử nghiệm điều chỉnh ngưỡng Hybrid trên CV tiếng Việt

Ngày 23/12/2026, lượt `vi_hybrid_threshold_01`. Kết quả thăm dò đo mức trùng với nhãn AI trên dữ liệu giả lập từng được xem. Tiêu chí mới được đề xuất sau khi biết kết quả lần trước. Đây không phải đánh giá độc lập. Không thay đổi ngưỡng trên web, không huấn luyện lại.

## Dữ liệu và cấu hình

- Dùng lại 38 cặp, nhãn và cách chia tập của [thử nghiệm trước](NHAT_KY_BA_PHUONG_PHAP_VI.md). Tập chọn ngưỡng gồm 18 cặp CNTT từ `bilingual_pilot_v1`, bỏ 1 cặp chưa rõ. Tập đối chiếu gồm 20 cặp từ `annotation_trial_20_vi_v1`, bỏ P018 chưa rõ. Có 4 nhãn 1 trong 17 cặp chọn ngưỡng và 5 trong 19 cặp đối chiếu.
- Giữ nguyên văn bản, tách dòng trống theo API, tiền xử lý text-features-v1, SBERT resume-fit-v2 epoch 3 và trọng số 50% ngữ nghĩa, 30% kỹ năng, 20% kinh nghiệm. Chạy CPU qua API văn bản. 38 điểm Hybrid đều khớp với lượt trước trong sai số 0,00001 điểm. Thời gian Hybrid trung bình 187,43 ms/cặp, chưa gồm đọc PDF, OCR và khởi động mô hình.
- Dự đoán 1 khi điểm gốc đạt hoặc vượt ngưỡng. Quét 101 giá trị nguyên từ 0 đến 100. Quy tắc cũ chọn F1 cao nhất trên tập CNTT, sau đó ưu tiên Recall, gần 50 và ngưỡng thấp hơn nếu hòa. Quy tắc mới chọn ngưỡng nguyên cao nhất giữ đủ 4 cặp mang nhãn 1 trên tập CNTT. Điểm thấp nhất của nhóm này là 71,8426 nên chọn 71.

## Kết quả

| Tập | Ngưỡng | TP | FP | TN | FN | Precision | Recall | F1 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Chọn ngưỡng | 86 | 3 | 0 | 13 | 1 | 100,00% | 75,00% | 85,71% |
| Chọn ngưỡng | 71 | 4 | 2 | 11 | 0 | 66,67% | 100,00% | 80,00% |
| Đối chiếu | 86 | 0 | 0 | 14 | 5 | 0,00% | 0,00% | 0,00% |
| Đối chiếu | 71 | 5 | 0 | 14 | 0 | 100,00% | 100,00% | 100,00% |

Chỉ số tính cho lớp 1. Khi không dự đoán nhãn 1, quy ước Precision bằng 0. F1 tăng trên tập đối chiếu, đồng thời giảm 5,71 điểm phần trăm trên tập chọn ngưỡng. Ở ngưỡng 71 có thêm hai cặp dương tính giả trong tập CNTT. Khi bỏ lần lượt từng JD khỏi tập CNTT, ngưỡng mới là 71, 71, 88. Vì vậy, 71 là mốc thử nghiệm nhạy với thành phần dữ liệu.

Khảo sát sau khi chọn ngưỡng cho thấy trong 19 cặp đối chiếu, điểm cao nhất của nhãn 0 là 56,62 và thấp nhất của nhãn 1 là 78,83. Mọi ngưỡng nguyên từ 57 đến 78 đều đạt F1 100% trên chính tập nhỏ này. Cần thêm dữ liệu mới được đánh giá độc lập trước khi áp dụng ngưỡng.

## Tái lập và đọc log

Từ thư mục gốc, dùng môi trường, dữ liệu, checkpoint và thư mục mốc `research/runs/vi_three_02` của lần trước. Chọn thư mục đầu ra mới. Script kiểm tra SHA-256 của cấu hình, điểm gốc và hai tệp nhãn AI, đối chiếu cấu hình và điểm từng cặp trước khi phân tích.

```powershell
$env:HF_HUB_OFFLINE='1'
$env:OMP_NUM_THREADS='2'
$py='./ai-service/.venv/Scripts/python.exe'
$run='research/runs/vi_hybrid_threshold_repeat'
& $py -B -X utf8 research/test_matching_vi_demo.py --run-dir $run
& $py -B -X utf8 research/vi_hybrid_thresholds.py $run
```

Trong `research/runs/vi_hybrid_threshold_01`, tệp `pairs.csv` lưu điểm thành phần và thời gian của 38 cặp. `config.json` lưu tham số, phiên bản và mã băm. `summary.json` tổng hợp lần chạy. Trong thư mục `thresholds`, `sweep.csv` lưu 202 dòng kết quả, `decisions.csv` lưu dự đoán trước và sau, `comparison.json` lưu kiểm tra độ ổn định, cấu hình và ma trận nhầm lẫn. `verification.json` chứa kết quả đối chiếu độc lập bằng scikit-learn. Trong ZIP có thêm mã tạo biểu đồ và kiểm tra, chạy với đường dẫn thư mục `thresholds` làm đối số.
