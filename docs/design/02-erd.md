# ERD — Website đặt vé xe khách (một nhà xe duy nhất)

Tuân thủ SRS §6 (danh sách thực thể tối thiểu) và Skill database-design. **12 thực thể**: User, Bus, Route, Trip, Seat, Booking, BookingSeat, Payment, RefreshToken, CancellationRecord, CancellationPolicy, SystemSetting.

## 1. Sơ đồ ERD (Mermaid)

```mermaid
erDiagram
    User ||--o{ Booking : "đặt"
    User ||--o{ RefreshToken : "phiên"
    User ||--o{ CancellationRecord : "processedBy (admin)"
    Trip }o--|| User : "createdBy (admin ghi nhận)"
    Bus ||--o{ Trip : "phân công"
    Route ||--o{ Trip : "theo tuyến"
    Trip ||--o{ Seat : "có ghế"
    Trip ||--o{ Booking : "thuộc chuyến"
    Booking ||--o{ BookingSeat : "gồm ghế"
    Booking ||--o{ Payment : "thanh toán thử"
    Booking ||--o{ CancellationRecord : "hủy"
    Seat }o--o| Booking : "heldByBookingId"
    Seat ||--o{ BookingSeat : "giữ bởi"
    CancellationPolicy ||--o{ Booking : "áp dụng (snapshot)"
    RefreshToken o|--|| RefreshToken : "replacedById (luân chuyển)"

    User {
        uuid id PK
        string email UK
        string passwordHash
        string fullName
        string phone
        enum role "CUSTOMER|ADMIN"
        enum status "ACTIVE|BLOCKED"
        datetime createdAt
        datetime updatedAt
        datetime lastLoginAt
    }
    Bus {
        uuid id PK
        string licensePlate UK
        string name
        enum type "SEAT|SLEEPER|LIMOSINE"
        int totalSeats
        enum status "ACTIVE|MAINTENANCE|RETIRED"
        datetime createdAt
        datetime updatedAt
    }
    Route {
        uuid id PK
        string origin
        string destination
        int distanceKm
        enum status "ACTIVE|INACTIVE"
        datetime createdAt
        datetime updatedAt
        constraint UK origin+destination
    }
    Trip {
        uuid id PK
        uuid routeId FK
        uuid busId FK
        datetime departureTime
        datetime arrivalTime
        decimal price(12,2)
        enum status "SCHEDULED|CANCELLED|COMPLETED"
        uuid createdBy FK nullable
        datetime createdAt
        datetime updatedAt
    }
    Seat {
        uuid id PK
        uuid tripId FK
        string seatLabel
        int seatRow
        string seatColumn
        enum type "WINDOW|AISLE|MIDDLE"
        enum status "AVAILABLE|HELD|BOOKED|BLOCKED"
        uuid heldByBookingId FK nullable
        datetime heldUntil
        datetime createdAt
        datetime updatedAt
        constraint UK tripId+seatLabel
    }
    Booking {
        uuid id PK
        uuid customerId FK User.id
        uuid tripId FK
        enum status "PENDING|CONFIRMED|CANCELLED|EXPIRED|COMPLETED"
        datetime holdExpiresAt
        decimal totalPrice(12,2)
        json cancellationPolicySnapshot
        uuid cancellationPolicyId FK nullable
        datetime refundedAt nullable
        datetime createdAt
        datetime updatedAt
        datetime paidAt nullable
        datetime cancelledAt nullable
    }
    BookingSeat {
        uuid id PK
        uuid bookingId FK
        uuid seatId FK UK(active)
        string passengerName
        string passengerPhone nullable
        string passengerIdType nullable
        string passengerIdNumber nullable
        decimal priceAtBooking(12,2)
        string ticketCode UK
        enum state "ACTIVE|CANCELLED"
        datetime cancelledAt nullable
        datetime createdAt
        constraint UK bookingId+seatId
    }
    Payment {
        uuid id PK
        uuid bookingId FK
        decimal amount(12,2)
        enum status "PENDING|SUCCESS|FAILED|EXPIRED|REFUNDED"
        string method "MOCK_CARD"
        string idempotencyKey UK
        string transactionRef nullable UK
        datetime refundedAt nullable
        datetime createdAt
        datetime updatedAt
    }
    RefreshToken {
        uuid id PK
        uuid userId FK
        string tokenHash UK
        datetime expiresAt
        datetime revokedAt nullable
        uuid replacedById FK nullable
        datetime createdAt
    }
    CancellationRecord {
        uuid id PK
        uuid bookingId FK UK
        decimal refundAmount(12,2)
        decimal refundPercent
        json policySnapshot
        string reason
        uuid processedBy FK nullable
        datetime createdAt
    }
    CancellationPolicy {
        uuid id PK
        string name UK
        json bands "mảng: {minHoursBeforeDeparture, maxHoursBeforeDeparture, refundPercent}"
        boolean isDefault
        datetime effectiveFrom
        boolean active
        datetime createdAt
        datetime updatedAt
    }
    SystemSetting {
        string key PK
        string value
        string description
        datetime updatedAt
    }
```

## 2. Các thực thể (12) và quan hệ chính

| Thực thể | Ghi chú |
|---|---|
| `User` | Khách + admin chung bảng, phân biệt `role`; `status` BLOCKED khóa tài khoản (SRS §4.7). Không xóa user (RESTRICT), chỉ BLOCKED. |
| `Bus` | Xe + số ghế/loại xe (SRS §4.2). Xóa guard: RESTRICT nếu có Trip. |
| `Route` | Tuyến; UK(origin,destination). |
| `Trip` | Chuyến; `createdBy` FK→User nullable ghi nhận admin tạo (SRS §4.4); `price` source of truth server. |
| `Seat` | Ghế **theo chuyến** (SRS §6.53); UK(tripId,seatLabel); state machine AVAILABLE/HELD/BOOKED/BLOCKED (SRS §5.37); `heldByBookingId` FK→Booking nullable. |
| `Booking` | Đầu booking; ≤5 ghế (ứng dụng); status enum SRS §5.42; snapshot policy không hồi tố; `refundedAt` chống hoàn tiền trùng. |
| `BookingSeat` | booking↔ghế + hành khách + mã vé (SRS §6.56); UK(bookingId,seatId); partial UK(seatId) WHERE state='ACTIVE'; `ticketCode` UK. Vòng đời: xem §5. |
| `Payment` | Nhiều lần thử (SRS §6.57); status enum SRS §5.43; idempotencyKey UK; `refundedAt` chống hoàn trùng. |
| `RefreshToken` | (SRS §6.58) hash token; luân chuyển `replacedById` tự tham chiếu; không xóa dòng, chỉ `revokedAt`. |
| `CancellationRecord` | Hủy (SRS §6.59); UK(bookingId) → **một booking một record hủy**; `processedBy` FK→User nullable (admin thao tác thay). |
| `CancellationPolicy` | Chính sách hủy cấu hình (SRS §4.8); bands default SRS §5.44; future-only. |
| `SystemSetting` | Cấu hình chung (SRS §6.59): seatHoldMinutes, emailEnabled, mockPayment… **thực thể độc lập, không FK**. |

## 3. Cơ chế PostgreSQL chống "một ghế hai booking active/confirmed" (SRS §5.39–40, §6.61)

State machine trên dòng Seat + **atomic conditional UPDATE** + unique constraint; không check-then-insert. **Quy tắc khóa chung: mọi giao dịch chạm Booking phải `SELECT … FOR UPDATE` dòng Booking trước khi quyết định trạng thái** (tuần tự hóa pay vs expiry vs cancel).

1. **Unique inventory**: UNIQUE(tripId, seatLabel) trên Seat.
2. **Giữ ghế**: conditional UPDATE … WHERE status='AVAILABLE' RETURNING (xem `06-concurrency-hold.md`); UPDATE khóa dòng → giao dịch 2 tuần tự hóa, re-check WHERE thấy HELD/BOOKED/BLOCKED → 0 dòng → 409.
3. **Confirm BOOKED chỉ từ HELD và chỉ chủ booking** (`WHERE status='HELD' AND heldByBookingId=$booking`) → không confirm hai lần, không confirm ghế booking khác.
4. **Defense-in-depth**: `CREATE UNIQUE INDEX uq_bookingseat_active_seat ON BookingSeat(seatId) WHERE state='ACTIVE'` → tối đa một BookingSeat ACTIVE/ghế.
5. **Release an toàn đồng thời** (§4 chi tiết): idempotent conditional UPDATE; sweeper `FOR UPDATE SKIP LOCKED`; pay-vs-expiry tuần tự hóa qua lock dòng Booking.

## 4. Giải phóng ghế HELD hết hạn 10 phút — an toàn khi nhiều giao dịch đồng thời

Nguyên tắc: **mọi bước đều là conditional UPDATE idempotent** (vế WHERE tự tái kiểm sau lock), không dựa affected-count của giao dịch khác.

**Sweeper (định kỳ 30–60s), từng booking quá hạn:**
```sql
-- 1. Khóa+expire booking (conditional, một lần duy nhất qua máy trạng thái)
BEGIN;
SELECT id FROM "Booking" WHERE id=$b AND status='PENDING' FOR UPDATE;      -- lock, re-check dưới lock
UPDATE "Booking" SET status='EXPIRED' WHERE id=$b AND status='PENDING'
       AND "holdExpiresAt" < now();                                        -- affected=0 → booking không hợp lệ, ROLLBACK/next
-- 2. Payment PENDING chưa thanh toán → EXPIRED (chỉ PENDING)
UPDATE "Payment" SET status='EXPIRED' WHERE bookingId=$b AND status='PENDING';
-- 3. BookingSeat → CANCELLED (ghi cancelledAt)
UPDATE "BookingSeat" SET state='CANCELLED', "cancelledAt"=now() WHERE bookingId=$b AND state='ACTIVE';
-- 4. Giải phóng ghế HELD của booking này (WHERE owner) — an toàn kể cả ghế đã BOOKED (0 dòng)
UPDATE "Seat" SET status='AVAILABLE', "heldByBookingId"=NULL, "heldUntil"=NULL
WHERE "heldByBookingId"=$b AND status='HELD';
COMMIT;
```
**Sweeper quét diện rộng không owner** (ghế HELD hết hạn, kể cả dangling owner do booking bị xóa hiếm):
```sql
UPDATE "Seat" SET status='AVAILABLE', "heldByBookingId"=NULL, "heldUntil"=NULL
WHERE status='HELD' AND "heldUntil" < now();          -- idempotent: dòng đã AVAILABLE không khớp WHERE
```
Partial index `CREATE INDEX ix_seat_held ON Seat(heldUntil) WHERE status='HELD'` giúp sweeper nhanh.

**An toàn đồng thời**:
- Hai sweeper cùng chạy: UPDATE thứ hai re-check WHERE sau lock thấy status≠HELD (hoặc heldUntil đã NULL) → 0 dòng; release trùng là **idempotent**, không double-release lỗi.
- Sweeper vs thanh toán đang chạy: cả hai lock dòng Booking (`FOR UPDATE`) → tuần tự hóa. Thanh toán commit BOOKED trước → sweeper bước 1 affected=0 (Booking CONFIRMED) → không expire, bước 4 WHERE status='HELD' → 0 dòng, ghế BOOKED không bị giải phóng. Sweeper commit EXPIRED trước → thanh toán re-check thấy EXPIRED → 410, không chạm ghế.
- Sweeper vs giữ ghế mới: ghế HELD cũ released → AVAILABLE chỉ sau commit sweeper; giữ ghế mới khóa dòng chờ sweeper → thấy AVAILABLE → giữ được. Không có cửa sổ hai booking cùng HELD một ghế (vế WHERE status='AVAILABLE' trong UPDATE giữ).
- Lazy release khi đọc (xem `06`) chạy cùng điều kiện idempotent tương tự; ưu tiên sweeper lock Booking trước để tránh xung đột pay.

## 5. Vòng đời BookingSeat (giữ → thanh toán → hủy → hết hạn)

| Giai đoạn | Booking | Seat | BookingSeat | ticketCode |
|---|---|---|---|---|
| Giữ ghế thành công (T4) | PENDING, holdExpiresAt=+10ph | HELD, heldByBookingId=b, heldUntil=+10ph | state ACTIVE (tạo cùng lúc) | sinh, **chưa hiệu lực** (xác minh trả vé chờ thanh toán nếu Booking≠CONFIRMED) |
| Thanh toán SUCCESS (T7) | CONFIRMED, paidAt | BOOKED, heldByBookingId=NULL | ACTIVE (không đổi) | **hiệu lực** (Booking CONFIRMED/COMPLETED + state ACTIVE) |
| Thanh toán FAILED (còn giữ) | PENDING (giữ lại) | HELD đến hết giữ | ACTIVE | chưa hiệu lực |
| Hết hạn giữ / khách bỏ | EXPIRED | AVAILABLE (giải phóng) | **CANCELLED** + cancelledAt | vô hiệu (verify → EXPIRED/CANCELLED) |
| Hủy trước giờ đi (T8) | CANCELLED, cancelledAt, refundedAt nếu hoàn | AVAILABLE (giải phóng) | **CANCELLED** + cancelledAt | vô hiệu (verify → CANCELLED) |
| Chuyến hoàn thành | COMPLETED | BOOKED giữ lịch sử | ACTIVE (lịch sử vé đã đi) | verify → COMPLETED, vé đã dùng |

Quy tắc: `BookingSeat.state='CANCELLED'` **trước** khi Seat về AVAILABLE (đảm bảo partial UK active-seat không vi phạm dù tuần tự trong transaction); ticketCode UK giữ nguyên lịch sử, hiệu lực = f(Booking.status, BookingSeat.state).

## 6. Đối chiếu Payment ↔ CancellationRecord — chống thanh toán/hoàn tiền trùng

- **Thanh toán trùng**: `idempotencyKey` UK; luồng insert Payment(status=PENDING) → chuyển SUCCESS bằng conditional `UPDATE Payment SET status='SUCCESS' WHERE id=$p AND status='PENDING'` (affected=1 else 409 DUPLICATE_PAYMENT); Booking PENDING→CONFIRMED conditional một lần (`WHERE status='PENDING'`) nên **tối đa một SUCCESS/booking được confirm**; booking CONFIRMED rồi → pay tiếp 409.
- **Hoàn tiền trùng**: UK(bookingId) trên CancellationRecord → **một booking tối đa một record hủy**; hủy là chuyển trạng thái Booking `CONFIRMED→CANCELLED` conditional một lần (affected=0 → 409 ALREADY_CANCELLED/422); refund chỉ thực hiện khi `Booking.refundedAt IS NULL`, gắn `refundedAt=now()` trong cùng transaction; Payment REFUNDED chỉ dòng SUCCESS của booking đó, conditional `UPDATE Payment SET status='REFUNDED', refundedAt=now() WHERE bookingId=$b AND status='SUCCESS' AND refundedAt IS NULL` (affected phải =1, else ROLLBACK); endpoint cancel gọi lại lần 2 → trạng thái hiện tại + 409, không tạo record mới.
- Payment `EXPIRED`: chỉ PENDING chưa thanh toán khi booking EXPIRED (sweeper bước 2); SUCCESS/FAILED không đụng.
- Hoàn tiền chỉ tồn tại khi CancellationRecord.refundAmount>0 theo policy; refundAmount server tính từ policy snapshot + giá vé.

## 7. Ràng buộc khóa ngoại / cascade / null / index (rà soát)

| FK | On DELETE | Lý do |
|---|---|---|
| Seat.tripId → Trip | RESTRICT | không xóa chuyến còn ghế/booking |
| Seat.heldByBookingId → Booking | **SET NULL** | booking xóa hiếm; sweeper §4 giải phóng theo heldUntil |
| Booking.customerId/tripId → User/Trip | RESTRICT | giữ lịch sử booking (SRS §5.45) |
| Booking.cancellationPolicyId → CancellationPolicy | SET NULL | snapshot jsonb giữ dữ liệu |
| BookingSeat.bookingId/seatId | RESTRICT | không xóa booking/vé lịch sử |
| Payment.bookingId → Booking | RESTRICT | lịch sử thanh toán |
| RefreshToken.userId → User | RESTRICT | không xóa dòng token, chỉ revokedAt |
| RefreshToken.replacedById (tự tham chiếu) | SET NULL | token gốc revoked giữ lịch sử |
| CancellationRecord.bookingId → Booking | RESTRICT (UK) | một record hủy/binding, giữ lịch sử |
| CancellationRecord.processedBy → User | SET NULL | admin xóa không mất lịch sử hủy |
| Trip.routeId/busId/createdBy | RESTRICT/SET NULL(createdBy) | xe/tuyến có chuyến không xóa; createdBy SET NULL giữ chuyến |
| Trip.createdBy → User | SET NULL | lịch sử chuyến giữ lại |

Nullable khác: Seat.seatRow/seatColumn/type nullable (layout chưa sinh đủ); Bus.name nullable; User.phone nullable UK (NULL không trùng trong PG); Booking.holdExpiresAt nullable ngoài PENDING; paidAt/cancelledAt/refundedAt nullable theo trạng thái; Payment.transactionRef nullable UK; RefreshToken.replacedById/revokedAt nullable.

Index bổ sung: `Seat(heldUntil) WHERE status='HELD'` (sweeper); `Booking(status, holdExpiresAt)` (sweeper); `Payment(bookingId, status)`; `BookingSeat(bookingId)`; `RefreshToken(userId, expiresAt)`; `CancellationPolicy(isDefault, active)`; CHECK `refundPercent BETWEEN 0 AND 100`; `arrivalTime > departureTime`; `price >= 0`; `totalSeats > 0`.

Ràng buộc không biểu diễn trong Prisma schema thuần (partial index, conditional update, FK SET NULL policy) → migration SQL + tài liệu này (Skill database-design #13).
