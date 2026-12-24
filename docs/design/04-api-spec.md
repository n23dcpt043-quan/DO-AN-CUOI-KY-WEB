# Đặc tả REST API — Website đặt vé xe khách

Base: `http://localhost:8080/api/v1` (backend Express). Auth: `Authorization: Bearer <accessToken>` (trừ endpoint public). Refresh token truyền body `{refreshToken}`. Lỗi đồng nhất `{ "error": { "code": "...", "message": "..." } }`. Rate limiting cơ bản: auth `5/phút/IP`, còn lại `60/phút/IP` (SRS §8.3). Validation Zod server mọi đầu vào (SRS §8.2).

## Nhóm Auth & tài khoản
| # | Method | Path | Auth | Mô tả |
|---|---|---|---|
| A1 | POST | /auth/register | – | Đăng ký CUSTOMER: `{email,password,fullName,phone?}` → 201 user; 409 email tồn tại; rate limit |
| A2 | POST | /auth/login | – | `{email,password}` → `{accessToken,refreshToken,user{role}}`; admin đăng nhập cùng endpoint, RBAC sau |
| A3 | POST | /auth/refresh | – | `{refreshToken}` → accessToken mới; luân chuyển refresh token (thu hồi cũ) |
| A4 | POST | /auth/logout | ✔ | Thu hồi refresh token |
| A5 | GET | /auth/me | ✔ | Profile + role |
| A6 | PUT | /customer/profile | ✔ CUSTOMER | Cập nhật thông tin cá nhân (SRS §3.2) |

## Nhóm khách hàng — tìm chuyến & ghế
| # | Method | Path | Auth | Mô tả |
|---|---|---|---|
| T1 | GET | /trips?origin=&destination=&date=&page=&limit= | – | Tìm chuyến (SRS §3.3): trả danh sách `{id,route,departureTime,arrivalTime,durationMin,bus{type},price,availableSeats}` |
| T2 | GET | /trips/:id | – | Chi tiết chuyến (SRS §3.4) |
| T3 | GET | /trips/:id/seats | – | Sơ đồ ghế + trạng thái từng ghế (SRS §3.5); client không tự suy availability |
| T4 | POST | /bookings/hold | ✔ CUSTOMER | **Giữ ghế** (SRS §3.7): `{tripId, seatLabels:[≤5], passengers:[{seatLabel,name,phone?}]}` → 201 Booking PENDING + Seat HELD + `holdExpiresAt` (10 phút); 409 nếu ghế không AVAILABLE (chi tiết ghế nào); tối đa 5 ghế → 422 |
| T5 | GET | /bookings/:id | ✔ chủ | Chi tiết booking + ghế + trạng thái thanh toán |
| T6 | GET | /customer/bookings?status=&page= | ✔ CUSTOMER | Lịch sử đặt vé (SRS §3.9) |
| T7 | POST | /payments/mock | ✔ chủ booking | **Thanh toán mô phỏng** (SRS §3.8): `{bookingId, idempotencyKey, card:{holder,last4,expiry}}` → server kiểm tra booking PENDING/thuộc khách, số tiền khớp `Booking.totalPrice` **do server tính lại từ ghế**, card mock rule server-side → Payment SUCCESS/FAILED; idempotent theo key; thành công → Booking CONFIRMED, Seat BOOKED, vé + email nếu cấu hình |
| T8 | POST | /bookings/:id/cancel | ✔ chủ | Hủy theo chính sách (SRS §3.10): server tính refund từ policy snapshot + giờ khởi hành; sau giờ đi → 422 không hủy; tạo CancellationRecord, Seat giải phóng, Payment REFUNDED (nếu có) |
| T9 | GET | /bookings/:id/ticket | ✔ chủ | PDF vé có QR (SRS §3.11) |
| T10 | GET | /public/tickets/:code | – | Xác minh mã vé/QR → booking cơ bản, **không** lộ dữ liệu nhạy cảm hành khách |

## Nhóm admin (RBAC ADMIN trên mọi endpoint)
| # | Method | Path | Mô tả |
|---|---|---|---|
| B1 | GET/POST | /admin/buses | Danh sách/tạo xe (SRS §4.2) |
| B2 | GET/PUT/DELETE | /admin/buses/:id | Chi tiết/sửa/xóa (xóa guard booking) |
| R1 | GET/POST | /admin/routes | CRUD tuyến (SRS §4.3) |
| R2 | GET/PUT/DELETE | /admin/routes/:id | |
| P1 | GET/POST | /admin/trips | CRUD chuyến (SRS §4.4): tạo tự sinh ghế từ `Bus.totalSeats` |
| P2 | GET/PUT | /admin/trips/:id | Sửa; DELETE từ chối nếu có booking confirm (SRS §5.45) |
| P3 | POST | /admin/trips/:id/cancel | Hủy chuyến (guard: booking confirm → policy) |
| S1 | GET | /admin/trips/:tripId/seats | Quản lý ghế theo chuyến (SRS §4.5) |
| S2 | POST | /admin/seats/:id/block | BLOCKED từ AVAILABLE |
| S3 | POST | /admin/seats/:id/unblock | Về AVAILABLE (nếu HELD/BOOKED từ chối) |
| BK1 | GET | /admin/bookings?status=&customerId=&tripId=&from=&to=&page= | Xem/tìm/lọc booking (SRS §4.6) |
| CU1 | GET | /admin/users?role=CUSTOMER | Quản lý khách hàng (SRS §4.7) |
| CU2 | PATCH | /admin/users/:id/status | `{status:ACTIVE|BLOCKED}` trạng thái tài khoản |
| CP1 | GET/POST | /admin/cancellation-policies | Cấu hình chính sách hủy (SRS §4.8); tạo policy `effectiveFrom` tương lai, không hồi tố |
| RP1 | GET | /admin/reports/revenue?from=&to=&routeId=&tripId= | Báo cáo doanh thu (SRS §4.9); `Accept: text/csv` hoặc `?format=csv` → CSV |
| D1 | GET | /admin/dashboard | Dashboard số liệu từ DB (SRS §4.1): hôm nay/tuần/tháng booking, doanh thu, tuyến top, ghế trống |

## Quy tắc bảo mật API (SRS §5.41, §8)
- Mọi endpoint admin + booking theo chủ kiểm tra **server-side** role/ownership; không tin `userId`/`role` từ client (Skill backend-api #3).
- Giá vé thanh toán: server tính lại từ `BookingSeat.priceAtBooking` sum; client gửi amount chỉ để hiển thị, sai → 422 (SRS §5.41).
- Idempotency: T7 theo `idempotencyKey` UK; refresh luân chuyển một lần.
- Không log token/password (SRS §8.4).
