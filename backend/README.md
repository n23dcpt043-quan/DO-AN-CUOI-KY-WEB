# Backend - Website đặt vé xe khách (một nhà xe)

Express 5 + TypeScript + PostgreSQL + Prisma (client engine + `@prisma/adapter-pg`, không cần binary Rust khi chạy).

## Chạy (PowerShell, thư mục `backend/`)
```powershell
npm install
copy .env.example .env            # rồi sửa DATABASE_URL, JWT_*_SECRET (>=32 ký tự), SEED_*
npx prisma generate
npx prisma migrate deploy         # áp dụng migration vào database rỗng
npm run db:seed                   # dữ liệu mẫu (idempotent)
npm run dev                       # http://localhost:4000/health , /health/db
```

## Kiểm thử
```powershell
npm run typecheck
npm test                          # test thuần + test tích hợp
```
Test tích hợp cần **một database riêng** (bị TRUNCATE mỗi test):
```powershell
# tạo database datve_test, rồi đặt TEST_DATABASE_URL trong .env
$env:DATABASE_URL = "<TEST_DATABASE_URL>"; npx prisma migrate deploy
npm test
```
Không có `TEST_DATABASE_URL` thì các test tích hợp bị **bỏ qua** (skipped), không phải đạt.

E2E qua HTTP (cần backend + frontend đang chạy và đã seed): `node scripts/e2e.mjs`
(đặt `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD` trong môi trường).

## API (tiền tố `/api`)
| Nhóm | Endpoint |
|---|---|
| Auth | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`; `GET/PATCH /auth/me` |
| Công khai | `GET /locations`, `GET /trips?origin&destination&date`, `GET /trips/:id`, `GET /tickets/verify/:code` |
| Khách (cần đăng nhập) | `POST /bookings`, `GET /bookings`, `GET /bookings/:id`, `POST /bookings/:id/pay`, `POST /bookings/:id/cancel`, `GET /bookings/:id/ticket.pdf` |
| Admin (role ADMIN) | `GET /admin/dashboard`; CRUD `/admin/buses`, `/admin/routes`, `/admin/trips`; `PATCH /admin/trips/:id/seats/:seatNumber`; `GET /admin/bookings(/:id)`, `POST /admin/bookings/:id/cancel`; `GET /admin/customers`, `PATCH /admin/customers/:id/status`; `GET/PUT /admin/cancellation-policy`; `GET /admin/reports/revenue?from&to&groupBy=day|route|trip&format=json|csv` |

Lỗi luôn có dạng `{ "error": { "code", "message", "details?" } }`.

## Chống đặt trùng ghế
1. Ghế thuộc từng chuyến: `UNIQUE(tripId, seatNumber)`.
2. Tạo booking trong **một transaction**: khóa các dòng ghế bằng `SELECT … FOR UPDATE ORDER BY id` (thứ tự ổn định ⇒ không deadlock), kiểm tra `AVAILABLE`, rồi mới ghi.
3. Lớp phòng thủ cuối ở database: **partial unique index** `BookingSeat_seatId_active_key` trên `seatId` khi `isActive = true` — dù code lỗi, DB vẫn từ chối hai booking hiệu lực cùng một ghế.
4. Trigger: tối đa 5 ghế/booking, ghế phải thuộc đúng chuyến của booking.
5. Giữ ghế 10 phút (`HOLD_MINUTES`): hết hạn được giải phóng bởi (a) job nền mỗi `HOLD_SWEEP_SECONDS` giây và (b) "lazy expire" trước mọi lần đọc/đặt/thanh toán — nên đúng cả khi job trễ.
6. Thanh toán mô phỏng: khóa dòng booking, `idempotencyKey` UNIQUE, partial unique index chỉ cho 1 thanh toán `SUCCESS`/booking; số tiền luôn lấy từ server.
7. Hủy vé: hoàn tiền tính theo **bản chụp chính sách lúc đặt** (`Booking.cancellationPolicySnapshot`) ⇒ đổi chính sách không ảnh hưởng hồi tố; ghi `CancellationRecord`.

## Email
`EMAIL_MODE=dev` (mặc định): chỉ ghi log, API trả `email.status = NOT_SENT_DEV_MODE` — không giả vờ đã gửi.
`EMAIL_MODE=smtp`: cần `SMTP_HOST`, `SMTP_PORT` (+ `SMTP_USER/PASS`); lỗi gửi trả `FAILED`.
