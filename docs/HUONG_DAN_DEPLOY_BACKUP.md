# Hướng dẫn deploy và backup (chưa được thử trên máy chủ thật)

> Các bước dưới đây là hướng dẫn chuẩn; phần lệnh `pg_dump`/`pg_restore` và `prisma migrate deploy` là công cụ chính thức nhưng **chưa được chạy trên môi trường production của dự án này**. Hãy thử trên máy thử trước.

## 1. Biến môi trường production (backend)
- `NODE_ENV=production`
- `DATABASE_URL` trỏ tới PostgreSQL production (user riêng, quyền tối thiểu).
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`: chuỗi ngẫu nhiên >= 32 ký tự, khác nhau, **không** dùng giá trị của máy phát triển. Tạo bằng: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.
- `CORS_ORIGIN` = đúng địa chỉ frontend (https). `APP_BASE_URL` = địa chỉ frontend (dùng trong mã QR).
- `EMAIL_MODE=smtp` + `SMTP_*` nếu muốn gửi email thật; để `dev` thì API báo rõ không gửi.
- Frontend: `NEXT_PUBLIC_API_URL` = địa chỉ API (https). Biến này nằm trong bundle trình duyệt, không đặt secret.

## 2. Build và chạy
```powershell
# backend
cd backend; npm ci; npx prisma generate; npx prisma migrate deploy; npm run build; npm start
# frontend
cd frontend; npm ci; npm run build; npm start
```
- Chỉ chạy `npm run db:seed` ở production nếu muốn tạo tài khoản admin ban đầu; seed cũng tạo **dữ liệu chuyến mẫu** — hãy xóa/ẩn dữ liệu mẫu qua trang quản trị hoặc tự tạo admin thủ công, và đặt mật khẩu mạnh.
- Dùng HTTPS (reverse proxy như Nginx/Caddy hoặc nền tảng hosting). Chỉ chạy **một** tiến trình backend hoặc nhiều tiến trình đều an toàn (khóa ghế nằm ở database), nhưng job dọn ghế sẽ chạy ở mỗi tiến trình — vô hại vì idempotent.
- Giám sát `GET /health` (liveness) và `GET /health/db` (readiness).

## 3. Backup / restore PostgreSQL
Backup (định dạng custom, nén):
```powershell
pg_dump -h localhost -U <user> -d datve -Fc -f datve_2026-12-20.dump
```
Restore vào database rỗng:
```powershell
createdb -h localhost -U <user> datve_restore
pg_restore -h localhost -U <user> -d datve_restore --no-owner datve_2026-12-20.dump
```
Khuyến nghị:
- Lập lịch backup hằng ngày (Windows Task Scheduler) và giữ nhiều bản; lưu ngoài máy chủ.
- **Thử restore định kỳ** vào database tạm để chắc chắn bản backup dùng được.
- File dump chứa dữ liệu cá nhân (email, tên, SĐT hành khách): không commit lên Git, mã hóa khi lưu trữ ngoài.
- Không bao giờ xóa/sửa tay các bảng `Booking`, `Payment`, `CancellationRecord`, `BookingSeat` ở production: đây là lịch sử tài chính của đơn.

## 4. Sự cố thường gặp
- Backend thoát ngay với "Invalid environment configuration": thiếu/ngắn biến bắt buộc (thông báo chỉ nêu tên biến, không in giá trị).
- 503 ở `/health/db`: backend không kết nối được PostgreSQL.
- Ghế "kẹt" ở trạng thái giữ: job nền chạy mỗi `HOLD_SWEEP_SECONDS` giây, và mọi lần đọc/đặt/thanh toán đều tự giải phóng hold hết hạn.
