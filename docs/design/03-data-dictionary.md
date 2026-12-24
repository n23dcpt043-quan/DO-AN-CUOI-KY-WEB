# Data Dictionary — Website đặt vé xe khách

Từng bảng theo ERD (`02-erd.md`). Kiểu PostgreSQL; money `DECIMAL(12,2)` (SRS §6.61 không floating point); UUID khóa chính.

## User
| Cột | Kiểu | Ràng buộc | Mô tả |
|---|---|---|---|
| id | uuid | PK default gen_random_uuid() | |
| email | varchar(255) | UK, NOT NULL | Đăng nhập |
| passwordHash | varchar(255) | NOT NULL | bcrypt/argon2, không plaintext |
| fullName | varchar(100) | NOT NULL | |
| phone | varchar(20) | nullable UK | Liên hệ |
| role | enum | NOT NULL default CUSTOMER | CUSTOMER\|ADMIN |
| status | enum | NOT NULL default ACTIVE | ACTIVE\|BLOCKED |
| createdAt/updatedAt | timestamptz | NOT NULL default now() | |
| lastLoginAt | timestamptz | nullable | |

## Bus
| Cột | Kiểu | RB | Mô tả |
|---|---|---|---|
| id | uuid | PK | |
| licensePlate | varchar(20) | UK NOT NULL | Biển số |
| name | varchar(100) | nullable | Tên xe |
| type | enum | NOT NULL | SEAT\|SLEEPER\|LIMOSINE (SRS §4.2 loại xe) |
| totalSeats | int | NOT NULL >0 | Số ghế cấu hình |
| status | enum | NOT NULL default ACTIVE | ACTIVE\|MAINTENANCE\|RETIRED |

## Route
| Cột | Kiểu | RB | Mô tả |
|---|---|---|---|
| id | uuid | PK | |
| origin | varchar(100) | NOT NULL | Điểm đi |
| destination | varchar(100) | NOT NULL | Điểm đến |
| distanceKm | int | nullable | |
| status | enum | NOT NULL default ACTIVE | ACTIVE\|INACTIVE |
| UK(origin,destination) | | UK | Tránh tuyến trùng |

## Trip
| Cột | Kiểu | RB | Mô tả |
|---|---|---|---|
| id | uuid | PK | |
| routeId | uuid | FK→Route.id NOT NULL | |
| busId | uuid | FK→Bus.id NOT NULL | |
| departureTime | timestamptz | NOT NULL | Giờ đi |
| arrivalTime | timestamptz | NOT NULL | Giờ đến; CHECK arrival>departure |
| price | decimal(12,2) | NOT NULL ≥0 | Giá vé server-side |
| status | enum | NOT NULL default SCHEDULED | SCHEDULED\|CANCELLED\|COMPLETED |
| createdAt/updatedAt | timestamptz | | |
| INDEX(routeId, departureTime) | | index | Tìm chuyến nhanh |

## Seat (inventory theo chuyến)
| Cột | Kiểu | RB | Mô tả |
|---|---|---|---|
| id | uuid | PK | |
| tripId | uuid | FK→Trip.id NOT NULL ON DELETE RESTRICT | |
| seatLabel | varchar(10) | NOT NULL | "A1"… theo xe |
| seatRow/seatColumn | int/varchar | nullable | Vị trí sơ đồ |
| type | enum | nullable | WINDOW\|AISLE\|MIDDLE |
| status | enum | NOT NULL default AVAILABLE | AVAILABLE\|HELD\|BOOKED\|BLOCKED (SRS §5.37) |
| heldByBookingId | uuid | FK→Booking.id nullable | Booking đang giữ |
| heldUntil | timestamptz | nullable | Hết giữ lúc |
| UK(tripId,seatLabel) | | UK | |
| INDEX(tripId,status) | | index | Lọc ghế trống |

## Booking
| Cột | Kiểu | RB | Mô tả |
|---|---|---|---|
| id | uuid | PK | |
| customerId | uuid | FK→User.id NOT NULL | |
| tripId | uuid | FK→Trip.id NOT NULL | Một booking một chuyến |
| status | enum | NOT NULL default PENDING | PENDING\|CONFIRMED\|CANCELLED\|EXPIRED\|COMPLETED (SRS §5.42) |
| holdExpiresAt | timestamptz | nullable | Hết giữ (PENDING) |
| totalPrice | decimal(12,2) | NOT NULL | Tổng server tính |
| cancellationPolicyId | uuid | FK→CancellationPolicy.id nullable | Policy lúc tạo |
| cancellationPolicySnapshot | jsonb | nullable | Snapshot không hồi tố |
| paidAt / cancelledAt | timestamptz | nullable | |
| INDEX(customerId, createdAt) | | index | Lịch sử khách |

## BookingSeat
| Cột | Kiểu | RB | Mô tả |
|---|---|---|---|
| id | uuid | PK | |
| bookingId | uuid | FK→Booking.id NOT NULL ON DELETE RESTRICT | |
| seatId | uuid | FK→Seat.id NOT NULL | |
| passengerName | varchar(100) | NOT NULL | Hành khách ghế này |
| passengerPhone | varchar(20) | nullable | |
| passengerIdType/number | varchar(50) | nullable | CMND/CCCD nếu cần |
| priceAtBooking | decimal(12,2) | NOT NULL | Giá lúc đặt (server) |
| ticketCode | varchar(64) | UK NOT NULL | Mã vé xác minh |
| state | enum | NOT NULL default ACTIVE | ACTIVE\|CANCELLED |
| UK(bookingId,seatId) | | UK | |
| UNIQUE(seatId) WHERE state='ACTIVE' | | partial UK | Chống 2 booking active cùng ghế |

## Payment
| Cột | Kiểu | RB | Mô tả |
|---|---|---|---|
| id | uuid | PK | |
| bookingId | uuid | FK→Booking.id NOT NULL | |
| amount | decimal(12,2) | NOT NULL | |
| status | enum | NOT NULL default PENDING | PENDING\|SUCCESS\|FAILED\|EXPIRED\|REFUNDED (SRS §5.43) |
| method | varchar(20) | NOT NULL MOCK_CARD | Mô phỏng rõ ràng |
| idempotencyKey | varchar(128) | UK NOT NULL | Chống trùng thanh toán |
| transactionRef | varchar(64) | nullable UK | |
| INDEX(bookingId, createdAt) | | index | |

## RefreshToken
| Cột | Kiểu | RB |
|---|---|---|
| id uuid PK; userId FK→User.id NOT NULL; tokenHash varchar(255) UK NOT NULL; expiresAt timestamptz NOT NULL; revokedAt nullable; replacedById uuid nullable (luân chuyển); createdAt timestamptz |

## CancellationRecord
| Cột | Kiểu | RB | Mô tả |
|---|---|---|---|
| id uuid PK; bookingId uuid FK UK NOT NULL; refundAmount decimal(12,2) NOT NULL; refundPercent numeric(5,2); policySnapshot jsonb nullable; reason varchar(255); processedBy uuid FK→User nullable (admin thao tác thay); createdAt timestamptz | | | Hủy vé + hoàn tiền mô phỏng |

## CancellationPolicy
| Cột | Kiểu | RB | Mô tả |
|---|---|---|---|
| id uuid PK; name varchar(100) UK NOT NULL; bands jsonb NOT NULL e.g. [{"minHoursBeforeDeparture":24,"maxHoursBeforeDeparture":null,"refundPercent":100},...]; isDefault boolean NOT NULL default false; effectiveFrom timestamptz NOT NULL; active boolean NOT NULL default true; createdAt/updatedAt | | | Chính sách hủy cấu hình (SRS §4.8) |

Bands mặc định theo SRS §5.44: >24h trước giờ đi → 100%; 6–24h → 50%; <6h → 0%; sau giờ khởi hành → không hủy. Admin tạo policy mới `effectiveFrom` tương lai, không sửa hồi tố booking đã confirm (snapshot trên Booking).

## SystemSetting
| Cột | Kiểu | RB |
|---|---|---|
| key varchar(100) PK; value text NOT NULL; description text; updatedAt timestamptz | | seatHoldMinutes=10, emailEnabled=false, mockPayment=true… |

## Index/constraint checklist (SRS §6.61)
- UK email (User), UK licensePlate (Bus), UK(origin,destination) (Route), UK(tripId,seatLabel) (Seat), UK(bookingId,seatId) + partial UK active seat (BookingSeat), UK ticketCode, UK idempotencyKey, UK tokenHash.
- Index: Trip(routeId,departureTime); Seat(tripId,status); Booking(customerId,createdAt); Booking(tripId,status); Payment(bookingId).
- CHECK: arrivalTime>departureTime; price≥0; totalSeats>0; BookingSeat tối đa 5 ghế/booking do ứng dụng + test kiểm tra (SRS §5.36).
