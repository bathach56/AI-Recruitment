# Tài liệu AI Recruitment

## Bắt đầu

| Bạn cần | Tài liệu |
|---|---|
| Mở web, dừng dịch vụ, xử lý lỗi local | [Chạy local](CHAY_LOCAL.md) |
| Email, phân quyền và vị trí bảng mật khẩu riêng | [Tài khoản](ACCOUNTS.md) |
| Dùng bộ 5 ứng viên, 5 công ty và 5 JD | [Bộ test 5 lĩnh vực](BO_TEST_5_LINH_VUC.md) |
| Xem những gì đã làm, kiểm tra và giới hạn | [Tổng kết ngày 11/11/2026](TONG_KET_HIEN_TRANG_2026_11_11.md) |

## Sử dụng chức năng

- [Tạo CV, chọn CV chính và gợi ý việc làm](CV_CHINH.md).
- [Chatbox trợ lý nghề nghiệp Gemini](CHATBOX_GEMINI.md).
- [Ứng viên: CV, hồ sơ đã nộp và thông báo](CANDIDATE_WORKFLOW.md).
- [Công ty: xem CV, đối chiếu và gửi kết quả](RECRUITER_WORKFLOW.md).
- [Chọn đợt xét, đọc đánh giá AI và tải Excel](CHON_DOT_VA_XEM_CV.md).

## Nghiên cứu

1. [Thử gán nhãn 20 cặp tiếng Việt](THU_GAN_NHAN_20_CAP.md).
2. [Quy trình dữ liệu song ngữ, huấn luyện và đánh giá](../research/bilingual/README.md).
3. [Huấn luyện SBERT trên dữ liệu Hugging Face, dừng sớm và đọc biểu đồ](../research/TRAINING_SBERT.md).
4. [Nhật ký Cross-Encoder và so sánh với SBERT trên cùng 216 cặp kiểm thử](../research/NHAT_KY_CROSS_ENCODER.md).
5. [Điểm phù hợp của SBERT và Hybrid trên 38 cặp CV–JD tiếng Việt](../research/NHAT_KY_SBERT_HYBRID_VI.md).
6. [Thử nghiệm ba phương pháp với nhãn AI và quy trình đánh giá độc lập](../research/NHAT_KY_BA_PHUONG_PHAP_VI.md).
7. [So sánh ngưỡng Hybrid 86 và 71 trên dữ liệu tiếng Việt giả lập](../research/NHAT_KY_NGUONG_HYBRID.md).
8. [Kiểm thử tích hợp ngưỡng 71 trên web và trong Excel](../research/KIEM_THU_HYBRID_WEB_71.md).

Nhãn thử và điểm CV–JD không chứng minh độ chính xác mô hình. Các kết quả kiểm tra được ghi theo ngày; không coi là kết quả vừa chạy ở thời điểm đọc.

## Tra cứu khi phát triển

### OCR PDF scan (local)

Từ thư mục gốc dự án, chạy một lần:

```powershell
& '.\ai-service\.venv\Scripts\python.exe' -X utf8 tools/Setup-Ocr.py
```

Công cụ tải dữ liệu ngôn ngữ Anh/Việt từ phiên bản cố định của kho Tesseract chính thức vào `.cache/ocr/tessdata` (không commit). PyMuPDF 1.28.2 hiện có dùng bộ máy Tesseract tích hợp, không thêm package Python. Có thể chỉ định thư mục khác bằng `TESSDATA_PREFIX`, phải chứa cả `eng.traineddata` và `vie.traineddata`. Khởi động lại Python sau cài đặt.

Trang PDF không có text nhưng có ảnh/đồ họa được OCR local ở 200 DPI; trang có sẵn text giữ nguyên. Tối đa 10 trang OCR/tệp và 24 triệu pixel/trang. Kiểm tra ngân sách 60 giây trước mỗi trang; đây không phải cơ chế hủy một trang OCR đang chạy. Không tự tải dữ liệu hoặc gửi CV ra ngoài khi xử lý request. Thiếu dữ liệu OCR trả `ocr_unavailable`, OCR thất bại trả `ocr_failed`; không coi là tệp hỏng. Metadata parser ghi `ocr.pages`, từng segment ghi `extraction`, và cảnh báo người dùng đối chiếu chữ với PDF gốc. Chưa xử lý bổ sung vùng ảnh chứa chữ trên trang đã có text.

Trích xuất kinh nghiệm hỗ trợ trường có nhãn (năm/tháng), hoặc dòng độc lập như `18 tháng kinh nghiệm`, `2 years of experience`. Giữ đoạn bằng chứng và phát hiện giá trị mâu thuẫn; không cộng khoảng ngày, không suy diễn thời gian học/dự án/thực tập thành tổng năm đi làm. OCR và quy tắc trích xuất không phải huấn luyện lại Sentence-BERT; trọng số Hybrid giữ nguyên.

- [API frontend và tích hợp AI](reference/FRONTEND_API.md).
- [Tài khoản, công ty, công việc và API nghiệp vụ](reference/CAREER_PLATFORM.md).
- [Xử lý nhóm CV](reference/BATCH_CV.md).
- [Lưu đợt xét, bộ lọc và Excel](reference/SAVED_CV_REVIEWS.md).
- [Local, SQL, sao lưu và khôi phục chi tiết](reference/RUNBOOK_LOCAL_DAY_DU.md).
- [API dịch vụ AI đang dùng](../ai-service/BACKEND_API.md).
- [Rà soát chatbox nhánh anhkhang và phác thảo ứng viên](reference/CHATBOX_REVIEW_VA_PHAC_THAO.md).

## Tài liệu cũ

[Thư mục archive](archive/README.md) giữ báo cáo tuần/ngày, thiết kế và nhật ký thay đổi để tham khảo. Không dùng các hợp đồng API dự kiến, tài khoản cũ hoặc số liệu lịch sử trong đó thay hướng dẫn hiện tại.

Sắp xếp tài liệu ngày 13/11/2026; không thay mã nguồn ứng dụng hoặc dữ liệu SQL.
