# Theo dõi huấn luyện Sentence-BERT cho bài toán CV–JD

[Script huấn luyện](train_resume_matcher.py) tạo một checkpoint nghiên cứu riêng. Web tiếp tục dùng model được cấu hình trong `ai-service/api.py`.

## Dữ liệu và chia tập

Thí nghiệm dùng [Resume Job Description Fit trên Hugging Face](https://huggingface.co/datasets/cnamuangtoun/resume-job-description-fit/tree/08978e21714984bb417547d2c0f9b477f5298163). Đặt hai CSV dưới `data/external/resume-job-description-fit/`. Git bỏ qua thư mục này. [Biên bản kiểm tra dữ liệu](RESUME_JOB_FIT_DATA_AUDIT.md) nêu giới hạn về nguồn, nhãn và quyền sử dụng. Nguồn chưa công bố rõ giấy phép hay quy trình gán nhãn. Tránh phát tán CV, công bố lại dữ liệu hoặc suy rộng kết quả sang CV tiếng Việt.

| Tệp | Số cặp gốc | SHA-256 |
|---|---:|---|
| train.csv | 6.241 | `b86fa488a21258015de1750633a9ac410f701ff96bf533f68978dbe3adec6d40` |
| test.csv | 1.759 | `f3c48f4cc3559bf192ebb9c241a30c601b5b8b3eee6f1656dd4d26dfd4b0887a` |

Hai tệp gốc có CV trùng nhau. Quy trình hiện có gộp hai tệp, chuẩn hóa Unicode và khoảng trắng, lọc URL, email và chuỗi giống số điện thoại, rồi gom cặp trùng. Với seed 42, hàm `bucket` gán từng văn bản CV và JD vào một tập theo mã băm. Chỉ giữ cặp có cả hai văn bản cùng tập. Trong 8.000 dòng có 7 dòng lặp, 6 cặp có nhãn mâu thuẫn và 3.704 cặp có CV và JD thuộc hai tập khác nhau. Phép tách này ngăn trùng văn bản chính xác sau tiền xử lý. Có thể vẫn còn các bản viết lại hoặc bản gần giống.

| Tập | No Fit | Potential Fit | Good Fit | Tổng cặp | CV duy nhất | JD duy nhất |
|---|---:|---:|---:|---:|---:|---:|
| Train | 1.941 | 1.010 | 979 | 3.930 | 436 | 261 |
| Validation | 71 | 34 | 32 | 137 | 56 | 35 |
| Test | 101 | 62 | 53 | 216 | 67 | 41 |

## Chạy từ thư mục gốc

Thiết lập Python và model theo [README](../README.md). Dùng môi trường có PyTorch hỗ trợ CUDA cho lệnh dưới đây. Chọn tên thư mục mới cho mỗi lần chạy.

```powershell
$python = '.\ai-service\.venv\Scripts\python.exe'
& $python -X utf8 research/train_resume_matcher.py --base ai-service/.cache/sbert --data data/external/resume-job-description-fit --run-dir research/runs/hf_resume_fit_02 --seed 42 --epochs 10 --patience 2 --batch-size 8 --device cuda --bf16
```

Trên máy CPU, thay `--device cuda --bf16` bằng `--device cpu`. Tham số `--bf16` chỉ bật tính toán hỗn hợp khi huấn luyện trên GPU hỗ trợ BF16. Thay đổi batch size làm thay đổi số lần cập nhật trọng số, cần ghi rõ khi so sánh.

Kiểm tra nhanh bằng dữ liệu mô phỏng và vẽ lại biểu đồ của một lần chạy đã hoàn thành:

```powershell
& $python -X utf8 research/test_train_resume_matcher.py -v
& $python -X utf8 research/train_resume_matcher.py --base ai-service/.cache/sbert --run-dir research/runs/demo_01 --epochs 3 --patience 1 --batch-size 3
& $python -X utf8 research/training_plots.py research/runs/demo_01
```

Khi bỏ `--data`, script dùng dữ liệu mô phỏng để kiểm tra phần mềm. Không dùng các điểm này để đánh giá chất lượng. Tùy chọn cũ `--output` vẫn xuất model trực tiếp vào đường dẫn chỉ định sau khi hoàn thành.

## Cách đọc kết quả khi bảo vệ

1. Mỗi cặp CV–JD có nhãn tương ứng với giá trị cosine mục tiêu 0, 0,5 hoặc 1. AdamW cập nhật tham số với learning rate 0,00002 để giảm trung bình bình phương chênh lệch giữa cosine dự đoán và giá trị mục tiêu.
2. Sau mỗi epoch, model tắt dropout và chấm lại train và validation bằng cùng bộ trọng số. Đường loss dùng hai giá trị MSE này. Cột `optimization_loss` là trung bình loss trong quá trình cập nhật trọng số và có thể khác `train_loss`.
3. Hai ngưỡng phân loại được chọn trên validation ở từng epoch để tối đa hóa Macro F1. Mỗi lớp có trọng số bằng nhau trong Macro F1. Cùng cặp ngưỡng được dùng cho điểm train của epoch đó.
4. Lưu checkpoint khi Macro F1 validation tăng. Nếu hòa, giữ checkpoint sớm hơn. Khi không cải thiện trong hai epoch liên tiếp, dừng và nạp lại checkpoint tốt nhất. AdamW không được lưu để tiếp tục huấn luyện giữa chừng.
5. Sau khi chọn xong, chấm SBERT gốc và checkpoint trên cùng 216 cặp test. Mỗi model dùng ngưỡng riêng từ validation. Không dùng test để chọn epoch, ngưỡng hoặc siêu tham số. Tập test này đã được dùng trong lần thử trước nên cần công bố việc tái sử dụng khi báo cáo.
6. Nếu train loss tiếp tục giảm trong khi validation loss tăng kéo dài, đó là dấu hiệu học quá khớp. Dừng sớm có thể xảy ra chỉ vì F1 đi ngang. Một epoch dao động chưa đủ để kết luận. Điểm phù hợp của một CV cũng khác Macro F1 của cả tập.

## Tệp trong thư mục chạy

| Tệp | Nội dung |
|---|---|
| `run_config.json` | Tham số, phiên bản thư viện, mã băm dữ liệu và phân bố nhãn |
| `training_history.csv`, `training_history.json` | Loss, Precision, Recall, F1, hai ngưỡng, thời gian và số epoch chưa cải thiện |
| `best_model/` | Model tốt nhất, tokenizer, thông tin nguồn và ngưỡng trong `provenance.json` |
| `loss_curve.png`, `f1_curve.png`, `precision_recall_curve.png` | Biểu đồ cập nhật sau mỗi epoch. Vạch đứt biểu thị epoch được chọn |
| `evaluation.json`, `confusion_matrix.png` | So sánh trên test sau khi huấn luyện xong, hàng là nhãn thật, cột là dự đoán |

Để bảo toàn dữ liệu riêng và tránh đưa trọng số lớn vào Git, các lần chạy nằm trong `research/runs/` được bỏ qua. Sao lưu báo cáo và checkpoint riêng nếu chuyển máy.

## So sánh lần tinh chỉnh thứ hai với lần đầu

Để tái lập hai cấu hình, dùng các thư mục trống và giữ nguyên phiên bản dữ liệu, mô hình gốc, seed và batch size như trên. Lần thứ nhất chạy không kèm `--improved`. Lần thứ hai thêm cờ này. Cả hai huấn luyện từ mô hình gốc. Mỗi thư mục đầu ra phải có tên mới.

```powershell
$data = 'data/external/resume-job-description-fit'
$base = 'ai-service/.cache/sbert'
$old = 'research/runs/repro_v1'
$new = 'research/runs/repro_v2'
& $python -X utf8 research/train_resume_matcher.py --base $base --data $data --run-dir $old --epochs 10 --patience 2 --seed 42 --device cuda --bf16 --batch-size 8
& $python -X utf8 research/train_resume_matcher.py --base $base --data $data --run-dir $new --epochs 10 --patience 2 --seed 42 --device cuda --bf16 --batch-size 8 --improved
& $python -X utf8 research/compare_resume_runs.py --base $base --data $data --old $old --new $new --output "$new/comparison.json" --device cuda
& $python -X utf8 research/train_resume_lexical.py --base $base --data $data --run-dir research/runs/repro_lexical --seed 42
```

- Bản mới dùng AdamW với learning rate 0,00001. Trọng số lớp tỉ lệ nghịch với căn bậc hai số cặp cùng nhãn trong train. Từ epoch 2, nhân thêm 1,5 cho 388 cặp No Fit có cosine cao nhất trên 1.941 cặp No Fit của train ở epoch trước. Chuẩn hóa để trọng số trung bình bằng 1. Cột `optimization_loss` của bản mới vì thế là MSE có trọng số, còn hai đường MSE sau mỗi epoch đều không dùng trọng số.
- `calibrate_exact` xét tất cả ngưỡng phân biệt trên validation cùng hai giá trị biên. Các cặp có cosine bằng nhau luôn nằm cùng phía ngưỡng. Chọn epoch tốt nhất theo Macro F1 xác thực. Không chọn lại ngưỡng trên test.
- `compare_resume_runs.py` kiểm tra SHA-256, seed, tái tạo các ma trận nhầm lẫn từ checkpoint và tính khoảng bootstrap theo JD, 5.000 mẫu, seed 42. Với lần chạy gốc, thêm `--old-validation research/runs/hf_resume_fit_01/threshold_validation_only.json` nếu muốn kiểm tra riêng bản cũ đổi ngưỡng. Chỉ dùng tệp ngưỡng của đúng lần chạy tương ứng. Không áp ngưỡng cũ lên một lần huấn luyện lại khác.
- `train_resume_lexical.py` là thí nghiệm độc lập trên CPU, dùng SBERT gốc cố định, TF-IDF từ đơn và cụm hai từ, cùng Extra Trees cân bằng trọng số lớp. Vectorizer và các vector trung tâm được học trên train. Hai ngưỡng chia điểm kỳ vọng dự đoán được chọn trên validation. Web không tự nạp bộ phân loại này.
- Kết quả theo một seed có thể thay đổi giữa các lần chạy GPU. Tập test này đã xuất hiện trong thí nghiệm trước. Không dùng kết quả lặp lại trên tập đó để cam kết hiệu quả với CV mới.
