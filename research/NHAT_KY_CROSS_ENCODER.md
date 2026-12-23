# Nhật ký đối chiếu Cross-Encoder với SBERT

Ngày 23/12/2026, lần chạy `hf_cross_encoder_01`. Mục tiêu là kiểm tra xem đọc chung JD và CV có giúp phân loại ba mức phù hợp tốt hơn SBERT cải tiến hay không. Đây là thí nghiệm riêng, web vẫn dùng cấu hình hiện có.

## Kết quả trên 216 cặp kiểm thử

| Mô hình | Precision macro | Recall macro | F1 macro | Dự đoán đúng |
|---|---:|---:|---:|---:|
| SBERT gốc | 39,03% | 38,48% | 38,30% | 84 |
| SBERT tinh chỉnh lần 1 | 43,17% | 42,05% | 41,94% | 94 |
| SBERT cải tiến | 46,47% | 46,07% | **44,03%** | 99 |
| Cross-Encoder MiniLM 6 lớp | 44,91% | 40,91% | **40,48%** | 89 |

**Kết luận.** Trong bốn cấu hình trên, SBERT cải tiến đạt Macro F1 cao nhất. Cross-Encoder thấp hơn 3,55 điểm phần trăm. Cả hai chưa đạt mục tiêu 50–60%. Macro F1 là trung bình của F1 từng nhãn. Điểm phù hợp của một hồ sơ riêng lẻ có ý nghĩa khác.

Cross-Encoder nhận đúng 21/62 cặp có tiềm năng, so với 17/62 của SBERT cải tiến. Ngược lại, mô hình chỉ nhận đúng 44/101 cặp không phù hợp và 24/53 cặp phù hợp tốt. SBERT cải tiến lần lượt nhận đúng 49 và 33 cặp ở hai nhóm này.

## Nhật ký huấn luyện

| Epoch | Loss train | Loss validation | F1 train | F1 validation | Thời gian (giây) | Sự kiện |
|---:|---:|---:|---:|---:|---:|---|
| 1 | 0,8768 | 1,0406 | 64,09% | 39,97% | 22,16 | Lưu lần đầu |
| 2 | 0,6665 | 1,2186 | 71,04% | **42,62%** | 21,50 | Lưu bản tốt nhất |
| 3 | 0,5405 | 1,3667 | 76,36% | 40,56% | 21,40 | Chưa cải thiện |
| 4 | 0,4542 | 1,4187 | 79,52% | 39,00% | 22,15 | Dừng sớm |

Chọn epoch có Macro F1 validation cao nhất, ưu tiên epoch sớm hơn nếu bằng điểm. Validation loss thấp nhất ở epoch 1 nhưng F1 cao nhất ở epoch 2. Sau epoch 2, mô hình có dấu hiệu học quá khớp vì F1 train tăng, F1 validation giảm và hai đường loss đi ngược chiều. Chương trình dừng sau hai epoch liên tiếp không cải thiện và nạp lại epoch 2 trước khi đo test.

Tổng thời gian chuẩn bị và huấn luyện 171,20 giây, gồm cả nạp mô hình và mã hóa dữ liệu. Mã hóa và đánh giá test mất 0,75 giây trên GPU RTX 4060 Laptop khi mô hình đã nạp. Thời gian này không đo tốc độ xử lý tệp CV trên web.

## Cách làm và giới hạn

- Dùng [Resume Job Description Fit](https://huggingface.co/datasets/cnamuangtoun/resume-job-description-fit/tree/08978e21714984bb417547d2c0f9b477f5298163) và [quy trình tiền xử lý, tách tập của SBERT](TRAINING_SBERT.md). Chuẩn hóa văn bản, lọc thông tin liên hệ, gộp cặp trùng, loại cặp mâu thuẫn nhãn và tách theo nội dung CV và JD với seed 42. Sau khi lọc còn 3.930 cặp train, 137 validation, 216 test. Kiểm tra mã băm hai CSV, seed, số mẫu từng nhãn và trùng văn bản giữa các tập.
- [MiniLM 6 lớp](https://huggingface.co/cross-encoder/ms-marco-MiniLM-L6-v2/tree/233902d25c440f23af6f7d6e94d2946bac0bee0a) đọc JD trước, CV sau. Thay đầu ra một điểm bằng ba điểm cho No Fit, Potential Fit và Good Fit. Chọn nhãn có điểm cao nhất. Tinh chỉnh toàn bộ 22.714.371 tham số bằng AdamW, tốc độ học 0,00002, batch 8, tối đa 10 epoch, BF16.
- Dùng cross-entropy với trọng số mỗi nhãn bằng số mẫu train chia cho ba lần số mẫu train của nhãn đó. Sau mỗi epoch, đo lại loss không trọng số ở chế độ đánh giá cho cả hai tập. SBERT dùng MSE, do đó chỉ so sánh các chỉ số phân loại giữa hai mô hình.
- Giới hạn 512 token cho cả cặp, cắt bên dài hơn trước. Có 3.912 cặp train, 136 validation và toàn bộ 216 cặp test bị cắt. SBERT xử lý theo đoạn. Khác biệt mô hình nền và mục tiêu huấn luyện cũng có thể ảnh hưởng kết quả. Chưa đủ bằng chứng để quy nguyên nhân cho việc cắt văn bản.
- Đây là một lần chạy trên dữ liệu tiếng Anh. Tập test đã được xem trong các thí nghiệm trước. Cần thêm dữ liệu độc lập để đánh giá khả năng áp dụng cho CV tiếng Việt. Kết quả chỉ hỗ trợ người tuyển dụng.

## Đọc và tái lập kết quả

Các tệp trong `research/runs/hf_cross_encoder_01/` được lưu cục bộ và Git bỏ qua. `events.jsonl` ghi mốc giờ UTC, `training_history.csv` và `training_history.json` ghi từng epoch, `run_config.json` lưu tham số, phiên bản và mã băm, `best_model/` lưu checkpoint. `evaluation.json` chứa ma trận nhầm lẫn theo thứ tự nhãn ở trên, hàng là nhãn thật và cột là dự đoán.

Tại thư mục gốc dự án, dùng môi trường Python có các thư viện trong `run_config.json` và Matplotlib. Để kiểm tra các chỉ số từ ma trận nhầm lẫn và tạo lại `comparison.csv` cùng `learning_curve.png`, chỉ cần các nhật ký của ba lần chạy.

```powershell
python research/compare_cross_encoder.py research/runs/hf_cross_encoder_01 research/runs/hf_resume_fit_01 research/runs/hf_resume_fit_02
```

Để huấn luyện lại, chuẩn bị hai CSV theo hướng dẫn SBERT và giữ `hf_resume_fit_02/evaluation.json` làm mốc. Máy thử nghiệm dùng môi trường Python của bản V1.1 với thư viện CUDA ở `.cache/training-cu130` trong V1.3. Nếu chưa có mô hình nền, chạy đoạn Python sau từ thư mục gốc với tệp cấu hình đã lưu.

```python
import json
from pathlib import Path
from huggingface_hub import snapshot_download

base = Path(".cache/cross-minilm-l6")
config = Path("research/runs/hf_cross_encoder_01/run_config.json")
model = json.loads(config.read_text(encoding="utf-8"))["model"]
snapshot_download(model["model_id"], revision=model["revision"],
                  allow_patterns=list(model["sha256"]), local_dir=base)
(base / "provenance.json").write_text(json.dumps(model), encoding="utf-8")
```

Chạy vào thư mục mới để giữ nguyên log cũ. Kết quả có thể dao động theo thiết bị và môi trường.

```powershell
python research/train_cross_encoder.py --base .cache/cross-minilm-l6 --data data/external/resume-job-description-fit --reference research/runs/hf_resume_fit_02 --run-dir research/runs/hf_cross_encoder_repeat --seed 42 --epochs 10 --patience 2 --batch-size 8 --device cuda --bf16
```
