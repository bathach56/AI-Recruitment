# Chuẩn hóa JD và đối chiếu Hybrid ngày 23/12/2026

Mọi đường dẫn dưới đây tính từ gốc dự án AI Recruitment V1.3. Tệp kết quả nằm trong `research/runs/vi_jd_v1_01`. Tệp `before.csv` là bản sao bảng so sánh của `vi_hybrid_browser_38_01`. Điểm và nhãn cũ không bị ghi đè.

## Cách nhập JD

Web lấy tin tuyển dụng thuộc công ty đang đăng nhập. Tên vị trí được lưu riêng. Phần mô tả, yêu cầu và kinh nghiệm được ghép theo cùng thứ tự với thực nghiệm. Dùng trường kỹ năng cho các mục bắt buộc. Nếu có kỹ năng ưu tiên, thêm một dòng riêng trong ô yêu cầu ứng viên, ví dụ “Kỹ năng ưu tiên: Docker, Redis”. Danh sách này được tách khỏi văn bản ngữ nghĩa. Mục trùng nhóm bắt buộc sẽ chỉ tính một lần ở nhóm bắt buộc. Câu văn tự do không tự sinh kỹ năng ưu tiên. Các đợt cũ vẫn giữ cấu hình khi tạo.

Lệnh nghiên cứu với `--posted-jd` dùng cấu trúc trên cho hai bộ giả lập. Không có cờ này, lệnh vẫn dùng văn bản gốc để tái lập log cũ. Mã thực nghiệm xây dựng đầu vào từ văn bản và tiêu chí trước khi chấm. Sau khi chấm mới đọc điểm cũ và nhãn nháp để so sánh. Web không dùng điểm đã tính của thí nghiệm làm đầu vào.

## Kết quả và cách kiểm chứng

1. Build web thành công, 0 cảnh báo và 0 lỗi. Kiểm thử Node đạt 79/79. Bộ CvReviewChecks sử dụng SQL trong giao dịch hoàn tác, bao gồm kỹ năng ưu tiên trùng, khác chữ hoa và chữ thường, kỹ năng do máy khách tự gửi và chuẩn hóa xuống dòng.
2. Dùng Edge 159 ở chế độ không cửa sổ, Playwright 1.62.1 và LocalDB riêng. Tạo 8 tin kiểm thử bằng dữ liệu mẫu và đăng nhập qua giao diện. Tải DOCX, chờ bảng, ghi nhãn và tải Excel. Thời gian cộng 8 đợt là 97,581 giây. Dịch vụ thử đã dừng, LocalDB thử được giữ riêng. Mã đăng nhập ngẫu nhiên không được ghi vào log.
3. So sánh với API văn bản trên CPU, dùng SBERT resume-fit-v2 epoch 3, text-features-v1 và trọng số Hybrid 50/30/20. Điểm chưa làm tròn, ngưỡng 71, sai số cho phép 0,00001 điểm. Cả 8 cấu hình JD khớp. Từ 2/38 điểm khớp trước chuẩn hóa lên 38/38 sau chuẩn hóa. Độ lệch tuyệt đối trung bình giảm từ 3,143787 xuống 0. Chỉ P003 và P010 đổi điểm web. Giữ 11 cặp đạt và 27 cặp dưới ngưỡng. Đủ 38 dòng Excel khớp.
4. Chọn ngưỡng từ trước, không dò lại trên tập đối chiếu. Với nhãn nháp AI, bỏ hai cặp chưa rõ khi tính chỉ số. F1 Hybrid trên 17 cặp CNTT và 19 cặp năm ngành lần lượt là 80% và 100%. Đọc `summary.json` để xem cả TF-IDF và SBERT. Không suy rộng sang hồ sơ thực tế.
5. Xem `comparison.csv` để kiểm tra từng cặp. Cột raw_original và old_edge là hai điểm lịch sử. Cột offline và edge là hai điểm sau chuẩn hóa. Cột abs_delta là giá trị tuyệt đối của hiệu hai điểm mới. Các tệp cùng mã JD chứa ảnh, JSON và Excel. Thư mục offline chứa cấu hình, điểm, cosine và thời gian từng phương pháp. Tệp `forms.log` và `test_review.log` là kiểm thử phần mềm bằng dữ liệu tạm, chưa có người chấm.

## Hai phiếu độc lập

Chỉ gửi cho mỗi người một tệp Phieu_A.html hoặc Phieu_B.html. Hai phiếu chứa 38 cặp giống nhau theo thứ tự khác nhau. Không gửi kèm bảng điểm khi chấm. Nếu người chấm từng xem kết quả, cần ghi nhận hạn chế này. Mỗi người nhập mã riêng, đọc mô tả và CV, chọn nhãn, ghi bằng chứng vào bốn ô. Chọn “Tải phiếu JSON” để lưu trước khi đóng. “Mở lại” nhận đúng tệp của phiếu cùng phiên bản. Không cần mạng. Đổi tên bản cuối thành A.json và B.json.

Đặt hai tệp cạnh `review.py`, `form_ids.json` và `comparison.csv`. Chạy `python review.py` bằng Python 3. Lần đầu kiểm tra hai người, độ đầy đủ và tạo `doi_chieu.csv`. Sau khi trao đổi, điền ba cột cuối cho từng cặp. Dùng final_label bằng 1, 0 hoặc uncertain, adjudicator_id là mã người phân xử và rationale là lý do. Giữ định dạng CSV UTF-8 phân cách bằng dấu phẩy. Chạy lại cùng lệnh để tạo `human_summary.json` gồm số cặp đồng thuận ban đầu và chỉ số sau phân xử. Không sử dụng nhãn nháp để điền hộ nhóm. Không ghi đè phiếu gốc.

## Tái lập

Chuẩn bị .NET 10, LocalDB, sqlcmd, Edge, Node.js, Playwright, thư viện Python và checkpoint của dự án. Trỏ NODE_PATH đến node_modules có Playwright khi cần. Chép run.py, check.cjs, compare.py và before.csv vào thư mục mới `research/runs/repeat_jd_v1`. Mỗi lần chạy tạo cơ sở dữ liệu thử riêng. Dùng đúng mã web và research/test_matching_vi_demo.py đã chuẩn hóa.

```powershell
$dir = 'research/runs/repeat_jd_v1'
$py = './ai-service/.venv/Scripts/python.exe'
$env:HF_HUB_OFFLINE='1'
$env:OMP_NUM_THREADS='2'
dotnet build webAI/webAI.csproj --no-restore
node --test webAI/tests/*.test.cjs
dotnet run --project tests/CvReviewChecks/CvReviewChecks.csproj --no-restore
& $py -B -X utf8 "$dir/run.py"
& $py -B -X utf8 research/test_matching_vi_demo.py --include-tfidf --posted-jd --run-dir "$dir/offline"
& $py -B -X utf8 "$dir/compare.py"
```
