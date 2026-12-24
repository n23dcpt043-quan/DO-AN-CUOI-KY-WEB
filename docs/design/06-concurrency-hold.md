# Đặt ghế đồng thời, giữ ghế 10 phút và chống đặt trùng

Rủi ro trọng tâm (Skill project-planning #6, Skill database-design #6–9). Mọi thao tác **server-side**; frontend chỉ hiển thị.

## 1. Luồng giữ ghế (T4) trong một giao dịch

```
POST /bookings/hold
1. Validate: ≤5 ghế, cùng chuyến, Zod schema, auth chủ
2. BEGIN (Prisma $transaction)
3. Với mỗi seatLabel: atomic conditional UPDATE Seat SET status='HELD', heldByBookingId=:b, heldUntil=now()+10ph WHERE tripId AND seatLabel AND status='AVAILABLE'
   - affected==0 → ROLLBACK, 409 {seat: label, reason:'UNAVAILABLE'}
4. Tạo Booking PENDING (holdExpiresAt=now()+10ph, totalPrice=sum price server)
5. Tạo BookingSeat rows (passengers, priceAtBooking, ticketCode sinh)
6. COMMIT → 201 + holdExpiresAt
```

Điểm 3 là rào chắn trùng: **không có check-then-insert**; điều kiện `status='AVAILABLE'` nằm trong chính UPDATE nên hai giao dịch đồng thời không bao giờ cùng giữ được một ghế (xem 02-erd §3 giải thích lock). Thứ tự ghế trong request không quan trọng vì từng UPDATE độc lập; nếu muốn deadlock-free: sắp xếp seatLabel theo thứ tự cố định trước khi UPDATE.

## 2. Luồng thanh toán (T7) confirm

```
1. Kiểm tra Booking PENDING, thuộc chủ, holdExpiresAt > now (hết hạn → 410 EXPIRED, frontend phải giữ lại booking)
2. Server tính lại total = SUM(BookingSeat.priceAtBooking); amount client ≠ total → 422
3. Atomic UPDATE Seat SET status='BOOKED', heldByBookingId=NULL WHERE id IN seats AND status='HELD' AND heldByBookingId=:b
   affected < count → ROLLBACK 409 (ghế đã mất)
4. Payment row SUCCESS (idempotencyKey UK), Booking→CONFIRMED, paidAt
5. COMMIT → sinh PDF/QR ticketCode, email nếu cấu hình
```

## 3. Hết hạn giữ 10 phút — giải phóng server-side

Không dựa browser timer (Skill database-design #9). Ba lớp:
1. **Lazy release (chính)**: mọi đọc ghế/booking kiểm tra `Seat.status='HELD' AND heldUntil < now()` → atomic `UPDATE Seat SET status='AVAILABLE', heldByBookingId=NULL WHERE status='HELD' AND heldUntil<now()` (affected dòng = số ghế hết hạn) trong cùng transaction trước khi trả danh sách. Booking PENDING quá hạn → EXPIRED trước khi thanh toán (T7 bước 1 từ chối).
2. **Sweeper định kỳ** (node-cron/setInterval trong app, hoặc pg_cron nếu có): mỗi 30–60s chạy release query trên toàn bộ ghế HELD hết hạn + booking PENDING quá `holdExpiresAt` → EXPIRED, BookingSeat state CANCELLED, Seat AVAILABLE. Lazy release bảo đảm đúng ngay cả khi sweeper trễ.
3. **Idempotent release**: mọi giải phóng gắn `heldByBookingId=:b` để không giải phóng ghế booking khác.

## 4. Chống đặt trùng — checklist ràng buộc (xem 02-erd §3)

| Lớp | Cơ chế |
|---|---|
| Inventory unique | UK(tripId,seatLabel) Seat |
| Giữ trùng | conditional UPDATE status='AVAILABLE' (lock dòng) |
| Confirm trùng | BOOKED chỉ từ HELD + heldByBookingId |
| 2 booking active cùng ghế | partial UK BookingSeat(seatId) WHERE state='ACTIVE' |
| UK(bookingId,seatId) | một booking không giữ ghế 2 lần |
| UK ticketCode/idempotencyKey | vé/thanh toán không trùng |

## 5. Kịch bản kiểm thử đồng chạy (Checklist nghiệm thu "Chống giữ/đặt trùng ghế được kiểm thử đồng thời")

- 10 request giữ cùng ghế song song → đúng 1 thành công, 9 × 409.
- 2 request confirm cùng booking (thanh toán double-click) → 1 SUCCESS, 1 idempotent/409 nhờ idempotencyKey.
- Giữ ghế → hết hạn (điều chỉnh SystemSetting.seatHoldMinutes test=1ph hoặc fake clock) → ghế AVAILABLE trở lại, booking khác giữ được.
- Giữ ghế → thanh toán → hủy theo policy → ghế AVAILABLE, refund đúng band.
- Admin BLOCKED ghế đang HELD → từ chối (S2 guard).

## 6. Lưu ý Prisma

- Dùng `$transaction` với interactive callback; conditional UPDATE qua `updateMany` (trả count) hoặc raw SQL `UPDATE ... RETURNING` cho affected-rows chính xác; raw SQL migration cho partial index (Skill database-design #13).
- `SELECT ... FOR UPDATE` chỉ cần nếu đọc-modify-ghi nhiều dòng trong một giao dịch sau khi giữ (ví dụ đồng bộ cached availability); state machine trên UPDATE là đủ cho luồng chính.
