# Nhật ký thử nghiệm ba phương pháp trên CV tiếng Việt

Ngày 23/12/2026. **Mức trùng với nhãn nháp của AI trên dữ liệu giả lập.** Chưa có nhãn do hai người đánh giá độc lập xác nhận. Kết quả này không dùng để tuyên bố độ chính xác thực tế, đặt ngưỡng tuyển dụng hoặc so sánh trực tiếp với Macro F1 ba lớp trên tập tiếng Anh.

## Dữ liệu và giao thức

- Dùng nguyên văn 38 cặp tiếng Việt. Mã hồ sơ và mã công việc chỉ duy nhất trong từng bộ. Có 16 CV và 8 JD. Không sử dụng phiên bản tiếng Anh dịch từ cùng nội dung. Không có văn bản trùng hoàn toàn giữa hai bộ sau chuẩn hóa chữ hoa và khoảng trắng. Một CV hoặc JD có thể xuất hiện nhiều lần trong một bộ.
- Chọn ngưỡng trên 18 cặp CNTT của `bilingual_pilot_v1`. AI ghi nhận xét và nhãn nháp mới trong `reviewer_ai_draft_vi.csv`. Có 4 nhãn 1, 13 nhãn 0 và 1 cặp chưa rõ. CV_001 có kinh nghiệm SQL Server nhưng chưa rõ thời gian làm nhiệm vụ của JD_003.
- Đối chiếu trên 20 cặp của `annotation_trial_20_vi_v1` theo `reviewer_ai_draft.csv` đã có trước lần chạy. Có 5 nhãn 1, 14 nhãn 0 và 1 cặp chưa rõ. P018 thiếu bằng chứng về phạm vi công việc tiếp thị. Không dùng hai cặp chưa rõ để chọn ngưỡng hoặc tính chỉ số. Giữ cả hai trong log điểm.
- Hai bộ đã được xem trước đây và dùng để phát hiện thiếu sót trong danh mục kỹ năng. Đây là kiểm tra thăm dò trên bộ thực hành. Tập đối chiếu không còn độc lập với quá trình phát triển. Quy trình phê duyệt nghiên cứu trong `research/bilingual` giữ nguyên.
- Với mỗi phương pháp, chọn ngưỡng nguyên 0–100 tối đa hóa F1 của nhãn 1 trên 17 cặp. Khi bằng nhau, ưu tiên Recall, rồi ngưỡng gần 50 và cuối cùng ngưỡng thấp hơn. Điểm bằng hoặc cao hơn ngưỡng cho dự đoán 1. Không điều chỉnh lại sau khi đọc kết quả đối chiếu.

## Kết quả trên 19 cặp có nhãn nháp xác định

| Phương pháp | Ngưỡng | TP | FP | TN | FN | Precision | Recall | F1 | ms/cặp |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| TF-IDF | 53 | 5 | 0 | 14 | 0 | 100,00% | 100,00% | 100,00% | 3,15 |
| SBERT | 68 | 5 | 4 | 10 | 0 | 55,56% | 100,00% | 71,43% | 188,19 |
| Hybrid | 86 | 0 | 0 | 14 | 5 | 0,00% | 0,00% | 0,00% | 209,62 |

- Precision của Hybrid được quy ước 0 khi không dự đoán cặp nào là 1. Điểm cao nhất chỉ đạt 85,70. Năm cặp nhãn 1 đều có điểm Hybrid cao hơn 14 cặp nhãn 0. F1 bằng 0 phản ánh ngưỡng không phù hợp khi chuyển từ CNTT sang nhiều ngành. Không chọn lại ngưỡng dựa trên 19 cặp này.
- TF-IDF trùng nhãn ở 19/19 cặp. Bộ mẫu nhỏ, từ vựng theo ngành rất rõ, không thể suy rộng sang CV thực. Cần tập mới có nhãn độc lập và nhiều hồ sơ gần ranh giới.
- Mỗi mô hình được đo qua API văn bản trên CPU. Thời gian trung bình trên 38 cặp của lần chạy thứ hai, loại thời gian khởi động, đọc PDF và OCR. API áp dụng text-features-v1, TF-IDF dùng 30 văn bản phát triển, từ đơn và cụm hai từ. SBERT dùng resume-fit-v2 epoch 3. Hybrid dùng 50% SBERT, 30% kỹ năng và 20% tổng kinh nghiệm.

## Đối chiếu trước và sau cải tiến

| Chỉ tiêu trên 38 cặp nguyên văn | Trước | Sau |
|---|---:|---:|
| Cặp có điểm tổng Hybrid | 0 | 38 |
| Cặp có yêu cầu ngoài danh mục | 32 | 4 |
| Cặp cần rà soát kỹ năng | 37 | 12 |
| Điểm kỹ năng trung bình | 20,41 | 35,63 |

Danh mục 1.1 bổ sung 30 mục và 2 cách gọi. Ba yêu cầu còn ngoài danh mục là giải thích kết quả, kiểm tra chất lượng và bảo mật thông tin. Quy tắc 1.5 đọc câu ghi tổng số năm đứng đầu dòng ngay cả khi còn câu sau. Phiên bản cũ phải tách dòng trước khi chấm mới có 38 điểm tổng. Mức 49,04 ở lần đã tách dòng và 53,60 ở lần mới là điểm phù hợp trung bình, không phải F1.

## Chạy lại từ thư mục gốc

Cần môi trường Python, checkpoint và dữ liệu đúng phiên bản trên máy theo [hướng dẫn](../docs/CHAY_LOCAL.md). Chọn thư mục chưa tồn tại. Hai lần chạy `vi_three_01` và `vi_three_02` cho cùng điểm và chỉ số. Lần hai sửa cách đếm mã CV và JD trùng tên giữa hai bộ và bổ sung tổng hợp TF-IDF. Dùng bản thứ hai cho báo cáo.

```powershell
$py = './ai-service/.venv/Scripts/python.exe'
$env:HF_HUB_OFFLINE = '1'
$env:OMP_NUM_THREADS = '2'
$out = 'research/runs/vi_three_repeat'
& $py -B -X utf8 research/test_matching_vi_demo.py --include-tfidf --run-dir $out
& $py -B -X utf8 research/vi_pilot_agreement.py $out "$out/ai_draft" --ai-draft
```

Trong mỗi lần chạy, `config.json` lưu mã băm, cấu hình, phiên bản và tiêu chí JD. `pairs.csv` lưu điểm và bằng chứng từng cặp. `summary.json` tổng hợp điểm. `ai_draft/predictions.csv` lưu nhãn, dự đoán, tập và điểm. `ai_draft/metrics.json` lưu quy tắc, ngưỡng, ma trận nhầm lẫn và chỉ số. Bản thứ hai có thêm `verification.json` đối chiếu bằng scikit-learn.

## Gán nhãn thủ công

Giải nén riêng gói phiếu độc lập. Mở `DOC_TRUOC.html` để xem 38 cặp không kèm nhãn hoặc điểm. Hai người thống nhất tiêu chí JD rồi điền riêng `reviewer_a.csv` và `reviewer_b.csv` bằng mã người đánh giá khác nhau. Sau khi cả hai hoàn tất, người phân xử ghi nhãn cuối và căn cứ vào `adjudication.csv`. Không sao chép nhãn nháp vào phiếu. Giữ `uncertain` nếu chưa đủ chứng cứ.

Đặt ba tệp đã hoàn tất trong `research/runs/vi_review_done`. Chạy lệnh sau để tính lại ngưỡng và chỉ số, tách biệt với báo cáo nhãn AI.

```powershell
& ./ai-service/.venv/Scripts/python.exe -B -X utf8 research/vi_pilot_agreement.py research/runs/vi_three_02 research/runs/vi_three_02/reviewed --review research/runs/vi_review_done
```

Phần mềm chỉ kiểm tra mã cặp, độ đầy đủ và định dạng phiếu. Người thực hiện chịu trách nhiệm xác minh tính độc lập. Ngay cả khi đã phân xử, đây vẫn là bộ giả lập đã dùng để phát triển, cần bộ dữ liệu mới để đánh giá khả năng tổng quát hóa.
