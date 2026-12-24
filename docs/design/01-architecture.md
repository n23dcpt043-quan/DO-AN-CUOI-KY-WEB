# Thiết kế hệ thống — Website đặt vé xe khách (một nhà xe duy nhất)

Giai đoạn 0 — Tài liệu kiến trúc tổng thể
Dựa trên `01_SRS_YEU_CAU_NGHIEP_VU.md`, `02_CLAUDE_CODE_INSTRUCTIONS.md`, `04_ACCEPTANCE_CHECKLIST.md` và các Skill trong `.claude/skills/`.

## 1. Phạm vi và ngoài phạm vi

**Trong phạm vi** (bám SRS §3, §4):
- Vai trò `CUSTOMER` (12 chức năng khách hàng) và `ADMIN` (9 chức năng quản trị), một nhà xe duy nhất.
- Tìm chuyến → chọn ghế (≤5/booking) → giữ ghế 10 phút → thanh toán mô phỏng → vé PDF/QR → hủy theo chính sách.
- Admin CRUD xe/tuyến/chuyến/ghế theo chuyến, quản lý booking/khách hàng, chính sách hủy, báo cáo doanh thu + CSV.

**Ngoài phạm vi** (không xây dựng):
- Sàn giao dịch nhiều nhà xe / marketplace.
- Thanh toán ngân hàng thật, cổng thanh toán thật, ví điện tử thật.
- Gửi email thật khi chưa cấu hình dịch vụ email (chế độ dev phải rõ ràng, không giả vờ đã gửi).
- SMS/OTP qua điện thoại, đăng nhập mạng xã hội.
- App mobile native (chỉ responsive web).

## 2. Actors và user journeys (tóm tắt)

- **CUSTOMER**: đăng ký/đăng nhập → tìm chuyến (điểm đi, điểm đến, ngày) → xem chi tiết chuyến → xem sơ đồ ghế, chọn ≤5 ghế → nhập hành khách từng ghế → tạo booking (giữ ghế 10 phút) → thanh toán mô phỏng → vé PDF/QR, email nếu cấu hình → lịch sử booking → hủy theo chính sách, xem hoàn tiền mô phỏng.
- **ADMIN**: dashboard (số liệu từ DB) → CRUD xe/tuyến/chuyến/ghế theo chuyến → xem/tìm/lọc booking → quản lý khách hàng/trạng thái tài khoản → cấu hình chính sách hủy → báo cáo doanh thu (khoảng thời gian, tuyến, chuyến) + CSV.

## 3. Kiến trúc tổng thể (3 lớp + DB)

```
Browser (Next.js App Router, SSR)
        │ REST/JSON (fetch)
        ▼
API Gateway Layer: Express + TypeScript (routes/controllers)
        ▼
Service Layer: nghiệp vụ (booking, payment, cancellation...)
        ▼
Repository/Data Layer: Prisma Client → PostgreSQL 16+
```

- **Frontend**: Next.js **App Router** + **TypeScript** + **Tailwind CSS** (theo SRS §7). Server Components mặc định (SSR/SSG/ISR theo trang), Server Actions cho form đơn giản nếu phù hợp; **không mock API cho chức năng chính** khi đã có API thật. Trạng thái loading/empty/validation/success/error bắt buộc. Responsive desktop/mobile, semantic HTML, bàn phím.
- **Backend**: Node.js + **Express + TypeScript**, layered routes/controllers → services → repositories (theo Skill backend-api). Validation **Zod** ở server (và client cho UX), không tin giá/role/userId/seatAvailability từ client. Rate limiting cơ bản (express-rate-limit) trên auth/public endpoints. Lỗi đồng nhất: `{ error: { code, message } }` + HTTP status chuẩn. Log không chứa secret/token/password.
- **Database**: **PostgreSQL + Prisma** (schema → migrations → seed). UUID PK, money `Decimal(12,2)`, index/unique/check constraint đúng chỗ. Migration chạy từ DB rỗng; seed deterministic, không secret.
- **Auth**: bcrypt/argon2 hash password; access token (JWT, ngắn hạn) + refresh token (lưu bảng `RefreshToken`, luân chuyển, thu hồi khi logout). RBAC hai role CUSTOMER/ADMIN kiểm tra **server-side** trên mọi endpoint bảo vệ.
- **Email**: adapter (Nodemailer/Resend) với cấu hình từ env; nếu chưa cấu hình → chế độ dev ghi log rõ "KHÔNG gửi" (queue log), không giả gửi. Thất bại gửi phải quan sát được (SRS §3.12, Skill backend-api #12).
- **PDF/QR**: thư viện PDF server-side; QR chứa ticket code/booking ref, **không** chứa dữ liệu nhạy cảm hành khách (Skill backend-api #11); vé xác minh qua endpoint `/public/tickets/:code`.

### Sơ đồ luồng chính (Mermaid)

```mermaid
flowchart TD
  C[Khách CUSTOMER] -->|tìm chuyến| API
  API --> DB[(PostgreSQL)]
  C -->|chọn ghế ≤5| API
  API -->|UPDATE Seat status=HELD<br/>atomic conditional| DB
  C -->|thanh toán mô phỏng| API -->|Payment SUCCESS| DB
  API -->|Seat BOOKED, Booking CONFIRMED| DB
  C -->|tải vé| API -->|PDF/QR| C
  A[ADMIN] -->|CRUD/báo cáo| API --> DB
```

## 4. Quyết định kiến trúc chính

| # | Quyết định | Lý do / căn cứ SRS |
|---|---|---|
| 1 | Một booking chỉ thuộc **một chuyến** (Booking.tripId NOT NULL) | Sơ đồ ghế/giữ ghế theo chuyến; tối đa 5 ghế/booking cùng chuyến |
| 2 | Seat inventory = 1 dòng/trip+seatLabel, trạng thái state machine `AVAILABLE→HELD→BOOKED`, `BLOCKED` riêng | SRS §5 trạng thái ghế theo chuyến; atomic conditional UPDATE chống trùng (xem `06-concurrency.md`) |
| 3 | Giá tính/xác minh **server** từ Trip.price; client giá chỉ hiển thị | SRS §5.41 "không tin giá client gửi lên" |
| 4 | Chính sách hủy lưu bảng + snapshot tại thời điểm áp dụng | SRS §5.44 admin thay đổi chỉ cho booking tương lai, không hồi tố |
| 5 | Soft-ngăn xóa chuyến/xe có booking xác nhận (FK restrict + API guard + audit) | SRS §5.45 không làm sai lệch lịch sử |
| 6 | Giữ ghế 10 phút: lazy release khi đọc + sweeper định kỳ, server-side | SRS §5.38; Skill database-design #9 không dựa browser timer |
| 7 | Payment nhiều lần thử → bảng Payment 1-n Booking, idempotency key | SRS §6 Payment "có thể lưu nhiều lần thử" |
| 8 | Email dev mode mặc định OFF gửi thật, log rõ ràng | SRS §3.12 |

## 5. Rủi ro chính (đặt trùng ghế, hết hạn giữ ghế)

Xem `docs/design/06-concurrency-hold.md` — thiết kế chi tiết transaction/locking và giải thích ràng buộc PostgreSQL.

## 6. Kế hoạch triển khai theo giai đoạn (ánh xạ `02_CLAUDE_CODE_INSTRUCTIONS.md`)

| Gđ | Nội dung | Tài liệu thiết kế liên quan |
|---|---|---|
| 1 Nền tảng | scaffold, lint/format, env example, DB+migrations+seed, health check | 03 (schema), SystemSetting seed |
| 2 Backend | auth/RBAC, CRUD xe/tuyến/chuyến/ghế, booking/payment/cancel/PDF/QR/email, admin APIs + test module | 04 (API), 06 (concurrency) |
| 3 Frontend | customer screens, admin screens, API thật, responsive | 05 matrix cột UI |
| 4 Tích hợp | E2E, concurrency, permission, hold expiry, cancel/refund, PDF/QR, responsive chéo | 06 §5 test scenarios |
| 5 Hoàn thiện | README, .env.example, API docs, screenshots (nếu yêu cầu), checklist nghiệm thu, deploy guide | 04 checklist |

## 7. Rủi ro và giảm thiểu

| Rủi ro | Mức | Giảm thiểu |
|---|---|---|
| Đặt trùng ghế khi đồng thời | Cao | 06 §1–4 atomic conditional UPDATE + partial UK; test đồng chạy 06 §5 |
| Giữ ghế chết (crash giữa hold và pay) | Cao | heldUntil 10ph + lazy release + sweeper; booking EXPIRED chặn thanh toán quá hạn |
| Chính sách hủy hồi tố tranh cãi | Trung | snapshot policy trên Booking/CancellationRecord; admin chỉ policy future |
| Xóa/sửa chuyến có booking làm sai lệch lịch sử | Trung | DELETE guard P2 + FK RESTRICT + audit |
| Email giả gửi khi chưa cấu hình | Trung | adapter dev mode log rõ, flag emailEnabled=false mặc định; test bắt lỗi claim gửi |
| Rubric chưa có → khẳng định sai SSR/Server Actions/số commit | Trung | ⚠ ma trận 05 đánh dấu cần rubric; chỉ ghi checklist sau kiểm chứng |
| Hai thành viên 1 máy: nhầm author/account push | Trung | 07 quy trình 4 câu hỏi trước commit; kiểm tra `gh auth status` trước push |

