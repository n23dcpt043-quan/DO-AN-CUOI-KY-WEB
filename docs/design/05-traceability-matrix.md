# Ma trận truy vết yêu cầu → DB / API / UI / Test

Nguồn: SRS §3 (khách), §4 (admin), §5 (nghiệp vụ), §8 (phi chức năng). Cột Test = loại kiểm thử dự kiến (UT unit, IT integration, E2E). Các dòng **SSR/Server Actions** ghi theo SRS §9: phải đối chiếu rubric trước khi khẳng định — đánh dấu ⚠ cần rubric.

## Khách hàng (SRS §3)
| # | Yêu cầu | DB | API | UI | Test |
|---|---|---|---|---|---|
| 3.1 | Đăng ký/đăng nhập/đăng xuất/làm mới phiên | User, RefreshToken | A1–A5 | Trang login/register, header | UT auth service; IT login sai pass; rate limit |
| 3.2 | Quản lý thông tin cá nhân | User | A6 | Profile | UT update validation |
| 3.3 | Tìm chuyến theo điểm đi/đến/ngày | Trip, Route (+index) | T1 | Trang tìm chuyến, kết quả | IT search filter; E2E tìm chuyến |
| 3.4 | Xem chi tiết chuyến | Trip, Bus, Route | T2 | Trang chi tiết | UT ghép dữ liệu |
| 3.5 | Sơ đồ ghế, chọn ≤5 ghế/booking | Seat(tripId,status) | T3, T4 (422 quá 5) | Sơ đồ ghế, disabled state | IT chọn 6 ghế từ chối; E2E chọn ghế |
| 3.6 | Nhập thông tin hành khách từng ghế | BookingSeat | T4 passengers | Form passenger per seat | UT Zod schema |
| 3.7 | Tạo booking, giữ ghế 10 phút | Booking PENDING, Seat HELD, heldUntil | T4 holdExpiresAt | Màn giữ ghế đếm ngược (UX) | IT giữ ghế trùng 409; hết hạn giải phóng (xem 06) |
| 3.8 | Thanh toán mô phỏng | Payment, Booking CONFIRMED, Seat BOOKED | T7 | Checkout | IT sai số tiền 422; idempotent; E2E pay |
| 3.9 | Lịch sử đặt vé + chi tiết | Booking, BookingSeat | T5, T6 | Lịch sử, chi tiết | UT list/filter |
| 3.10 | Hủy theo chính sách; trạng thái hoàn tiền mô phỏng | CancellationRecord, Payment REFUNDED, Seat release | T8 | Nút hủy + modal xác nhận | IT từng band >24h/6–24h/<6h/sau giờ đi; refund đúng % |
| 3.11 | Tải vé PDF mã QR / mã vé xác minh | BookingSeat.ticketCode | T9, T10 | Nút tải vé, QR | UT PDF chứa QR; IT verify code sai 404 |
| 3.12 | Email xác nhận nếu cấu hình; dev mode rõ ràng, không giả gửi | SystemSetting.emailEnabled | server hook sau T7 | – (backend) | UT adapter: chưa cấu hình → log KHÔNG gửi, không throw giả |

## Admin (SRS §4)
| # | Yêu cầu | DB | API | UI | Test |
|---|---|---|---|---|---|
| 4.1 | Dashboard số liệu từ DB | aggregate queries | D1 | Admin dashboard | IT số liệu khớp seed |
| 4.2 | CRUD xe, cấu hình số ghế/loại | Bus | B1,B2 | Quản lý xe | UT CRUD; xóa guard |
| 4.3 | CRUD tuyến | Route | R1,R2 | Quản lý tuyến | UT UK trùng tuyến |
| 4.4 | CRUD chuyến: giờ, xe, giá, trạng thái | Trip (+ sinh Seat) | P1–P3 | Quản lý chuyến | IT sinh ghế đúng totalSeats |
| 4.5 | Quản lý ghế theo chuyến | Seat BLOCKED | S1–S3 | Quản lý ghế | IT block từ HELD từ chối |
| 4.6 | Xem/tìm/lọc booking | Booking index | BK1 | Quản lý booking | UT filter |
| 4.7 | Quản lý khách hàng + trạng thái tài khoản | User.status | CU1,CU2 | Quản lý khách hàng | IT BLOCKED → API 403 |
| 4.8 | Cấu hình chính sách hủy | CancellationPolicy | CP1 | Cấu hình policy | UT effectiveFrom tương lai; không hồi tố snapshot |
| 4.9 | Báo cáo doanh thu khoảng/tuyến/chuyến + CSV | Payment/Boking aggregate | RP1 | Báo cáo + nút CSV | IT CSV header đúng |

## Nghiệp vụ (SRS §5) & phi chức năng (§8)
| # | Yêu cầu | Thiết kế | Test |
|---|---|---|---|
| 5.36 | ≤5 ghế/booking | validate T4 | IT 6 ghế 422 |
| 5.37 | Trạng thái ghế AVAILABLE/HELD/BOOKED/BLOCKED | Seat.status enum | UT transitions |
| 5.38 | Giữ 10 phút, hết hạn giải phóng | heldUntil + sweeper/lazy | IT hết hạn (xem 06) |
| 5.39–40 | Không bán/giữ trùng; backend+DB transaction | 02-erd §3 | IT concurrent 10 request cùng ghế 1 thành công |
| 5.41 | Giá tính/xác minh server | T7 recompute | IT amount sai 422 |
| 5.42–43 | Status booking/payment enum | enum + transitions guard | UT máy trạng thái |
| 5.44 | Policy hủy bands + không hồi tố | snapshot Booking | UT từng band |
| 5.45 | Không xóa/sửa chuyến có booking confirm sai lệch lịch sử | DELETE guard P2 | IT xóa từ chối |
| 8.1 | Responsive | CSS breakpoints | E2E mobile viewport ⚠ |
| 8.2 | Validation client+server | Zod 2 lớp | UT schema |
| 8.3 | Bảo mật password/auth/RBAC/rate limit | middleware | IT 403 role sai |
| 8.4 | Lỗi đồng nhất, log không secret | error shape | UT log scrub |
| 8.5 | Migration+seed chạy được | prisma migrate/seed | test migrate từ DB rỗng |
| 8.6–8.7 | README/.env.example | tài liệu Gđ5 | checklist |
| 9 | SSR/SSG/ISR, Server Actions, số CRUD, số commit ⚠ | ghi trong checklist nghiệm thu sau khi có rubric | – |

⚠ = cần rubric/đề bài gốc đối chiếu (SRS §9): chưa khẳng định SSR/SSG/ISR, Server Actions, số lượng CRUD/test/commit cho đến khi kiểm chứng.
