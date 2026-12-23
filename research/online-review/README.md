# Đánh giá CV trực tuyến

Hai người chấm cùng 38 cặp giả lập theo hai thứ tự khác nhau. Chỉ chủ phiếu đăng nhập trên /ket-qua được xem bài, tải JSON và sao chép liên kết chưa dùng. Mỗi liên kết giữ chỗ cho một lần nộp. Không đăng công khai đường dẫn mời. Bản nháp nằm trên trình duyệt của người chấm. Khi nộp, máy chủ lưu bài hoàn chỉnh vào D1.

Cấu hình Sites Cloudflare Worker với D1 DB, migration trong drizzle và ba biến bí mật REVIEW_OWNER (email đăng nhập của chủ phiếu), INVITE_A và INVITE_B (hai mã độc lập, mỗi mã 32 ký tự URL-safe). Không đưa giá trị thật vào mã nguồn. Bản dựng dùng scripts/build.sh rồi node scripts/validate-artifact.mjs. Trong môi trường phát triển có Node 24, chạy node scripts/preview.mjs để thử với SQLite trong bộ nhớ. Không dùng môi trường thử để thu phiếu thật.
