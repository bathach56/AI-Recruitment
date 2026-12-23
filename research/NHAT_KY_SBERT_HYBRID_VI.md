# Nhật ký SBERT và Hybrid trên CV tiếng Việt

Ngày 23/12/2026. Đây là điểm phù hợp trên dữ liệu giả lập. Hai bộ đều chưa có nhãn cuối cùng do người đánh giá xác nhận. Không dùng kết quả này để báo cáo Accuracy, Precision, Recall hay F1. Cần giữ kết quả tách biệt với phiếu đánh giá độc lập để tránh ảnh hưởng đến người gán nhãn.

## Kết quả

Dùng đúng các cặp có ngôn ngữ `vi` trong hai tệp `pairs.csv`. Mỗi cặp có trọng số như nhau. Mã CV và JD chỉ có ý nghĩa trong từng bộ.

| Dữ liệu | Số cặp | SBERT | Hybrid sau tách dòng | Kỹ năng | Kinh nghiệm |
|---|---:|---:|---:|---:|---:|
| bilingual_pilot_v1 | 18 | 43,74 | 50,69 | 38,06 | 87,04 |
| annotation_trial_20_vi_v1 | 20 | 56,37 | 47,55 | 4,53 | 90,00 |
| Chung | 38 | 50,39 | 49,04 | 20,41 | 88,60 |

1. Với văn bản gốc, SBERT chấm được cả 38 cặp. Hybrid trả về `incomplete` cho 38 cặp vì yêu cầu tổng kinh nghiệm đứng riêng một dòng. Không thay ô trống bằng số 0.
2. Tách câu “Tổng kinh nghiệm: … năm.” khỏi câu sau bằng dấu xuống dòng, trong bộ nhớ, cho cả hai mô hình. Kiểm tra không đổi từ nào. Sau khi tách, 38/38 cặp có điểm tổng. Đối chiếu từng cặp cho thấy điểm ngữ nghĩa và điểm kỹ năng không đổi.
3. Kiểm tra lại phép tính Hybrid từng dòng. Cùng một hồ sơ đứng đầu ở 7/8 JD giữa hai cách chấm. Đây là mức trùng thứ hạng, chưa có nhãn để đánh giá đúng sai. 32/38 cặp có yêu cầu chưa ánh xạ được vào danh mục kỹ năng. 37/38 cặp có ít nhất một kỹ năng cần xem lại.

## Cấu hình và phạm vi

- CPU, SBERT đa ngôn ngữ `resume-fit-v2`, epoch 3. Mã SHA-256 trọng số `086c45d6c414c613c4dafcbe7f40e69c575750fb2ef46d3fbccb15e7200c52f4`. Mỗi cặp dùng cùng CV và JD cho hai chế độ của `/api/ai/match` qua TestClient. Loại dòng CV trống theo API, dùng tiền xử lý text-features-v1 và chia đoạn theo giới hạn của SBERT. Không dùng dữ liệu PDF, OCR hay nhãn dự đoán sẵn.
- SBERT = 100 × max(0, cosine). Hybrid = 0,5 × SBERT + 0,3 × kỹ năng + 0,2 × kinh nghiệm. Dùng trọng số mặc định. Kỹ năng bắt buộc có trọng số 1,5 và kỹ năng ưu tiên có trọng số 1. Yêu cầu chưa nhận diện vẫn nằm trong mẫu số. Kinh nghiệm = 100 × min(1, tổng số năm / số năm yêu cầu).
- Bộ CNTT có 6 CV × 3 JD theo tiêu chí trong `jd_metadata.json`. Bộ năm lĩnh vực gồm 10 CV và 5 JD, mỗi JD ghép với 4 CV. Nhóm nhập tiêu chí từ phần yêu cầu của JD trước khi chạy, xem `config.json` của lượt thứ hai. Cần rà soát các tiêu chí này trước nghiên cứu chính thức.
- Thời gian trung bình trên mỗi cặp sau khi tách dòng là 177,07 ms với SBERT và 173,89 ms với Hybrid. Đo một lần mỗi chế độ sau một lượt làm nóng, đổi thứ tự gọi theo cặp. Chưa đủ để so tốc độ. Các con số chỉ là thời gian xử lý nội bộ của mô hình.
- Không cập nhật checkpoint, công thức Hybrid, dữ liệu nguồn hoặc phiếu của người đánh giá. Các kết quả chỉ phục vụ thử nghiệm, không dùng để tự động ra quyết định tuyển dụng.

## Tái lập

Chạy từ gốc dự án với môi trường V1.3 và checkpoint đã chọn theo [hướng dẫn](../docs/CHAY_LOCAL.md). Dùng hai thư mục mới cho mỗi lần lặp.

```powershell
$env:OMP_NUM_THREADS='2'
$env:HF_HUB_OFFLINE='1'
& ./ai-service/.venv/Scripts/python.exe -B -X utf8 research/test_matching_vi_demo.py --run-dir research/runs/vi_repeat_raw
& ./ai-service/.venv/Scripts/python.exe -B -X utf8 research/test_matching_vi_demo.py --run-dir research/runs/vi_repeat_split --split-years
```

Bản ghi gốc đặt trong `research/runs/vi_sbert_hybrid_01` (nguyên văn) và `research/runs/vi_sbert_hybrid_02` (tách dòng). Mỗi thư mục có `config.json` ghi cấu hình và mã băm, `pairs.csv` ghi điểm từng cặp và `summary.json` tổng hợp trên các cặp có đủ điểm cả hai mô hình. Bản gốc không có cặp đủ hai điểm nên đọc điểm SBERT ở cột `sbert` trong CSV.

Trong `pairs.csv`, `unknown` ghi kỹ năng chưa ánh xạ, `needs_review` gồm cả kỹ năng chưa ánh xạ và bằng chứng chưa rõ, `not_found` ghi yêu cầu chưa tìm thấy bằng chứng, `missing` ghi thành phần thiếu khi tính tổng. Thời gian tính bằng mili giây. Không cộng gộp hai lượt thành 76 mẫu độc lập.
