# Kiểm tra dữ liệu Resume–Job Description Fit

Nguồn công bố là [cnamuangtoun/resume-job-description-fit](https://huggingface.co/datasets/cnamuangtoun/resume-job-description-fit), bản có hai file `train.csv` và `test.csv` tại revision `08978e2`. Trang nguồn chưa nêu rõ giấy phép và quy trình gán nhãn. Cần xác minh quyền sử dụng dữ liệu trước khi huấn luyện.

Mỗi file có ba cột `resume_text`, `job_description_text` và `label`. Số liệu dưới đây được tính từ hai CSV local bằng bộ đọc CSV hỗ trợ văn bản nhiều dòng. So sánh trùng dựa trên nội dung trường chính xác.

| Tập | Số cặp | CV duy nhất | JD duy nhất | Good Fit | Potential Fit | No Fit | Cặp lặp | Dòng CV khớp mẫu email |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Train | 6.241 | 642 | 280 | 1.542 | 1.556 | 3.143 | 7 | 32 |
| Test | 1.759 | 477 | 71 | 458 | 444 | 857 | 0 | 9 |

Không có trường rỗng. Hai tập không trùng JD hoặc trùng nguyên cặp, nhưng có 476 CV giống hệt ở cả hai tập. Tập test hiện tại có thể dùng để khảo sát JD chưa gặp, với giới hạn là hầu hết CV đã xuất hiện ở train.

Khi quyền sử dụng được xác minh, chuẩn bị bản đã ẩn thông tin liên hệ, kiểm tra nhãn của các cặp lặp và chia lại theo nhóm CV và JD. Có thể phân bổ CV và JD độc lập theo tập, giữ các cặp có cả hai tài liệu cùng tập và báo cáo các cặp bị loại cùng phân bố nhãn. So sánh Sentence-BERT gốc và bản fine-tune trên cùng tập giữ riêng. Dùng tập CV–JD tiếng Việt được gán nhãn riêng để đánh giá mục tiêu tiếng Việt.
