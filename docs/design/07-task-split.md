# Phân chia nhiệm vụ hai thành viên — T-Anh-202 & Lee-A08

Tuân thủ `03_GIT_GITHUB_2_THANH_VIEN.md` / `HUONG_DAN…`: danh tính commit = người thực sự thực hiện + xem xét + xác nhận; không giả mạo; co-author chỉ khi cả hai thực sự cùng làm và đồng ý. **Đề xuất này cần hai thành viên xác nhận trước khi thực hiện.**

Quy tắc chung mỗi chức năng (theo HUONG_DAN §6): người phụ trách code+test → thành viên còn lại review → stage đúng file → author đúng → commit → push → PR → merge sau review/chấp thuận. Luân phiên review để cả hai tham gia thực sự.

## Đề xuất phân công theo giai đoạn

### Giai đoạn 1 — Nền tảng (chung, T-Anh-202 chủ trì scaffold/DB)
| Việc | Phụ trách | Review |
|---|---|---|
| Scaffold monorepo (Next + Express TS), lint/format, `.env.example`, README setup | **T-Anh-202** | Lee-A08 |
| Prisma schema, migrations, seed, health check, SystemSetting seed | **T-Anh-202** | Lee-A08 |

### Giai đoạn 2 — Backend
| Module | Phụ trách | Review |
|---|---|---|
| Auth/RBAC (register/login/refresh/logout, middleware), rate limiting | **T-Anh-202** | Lee-A08 |
| CRUD buses/routes/trips + sinh Seat inventory theo chuyến | **T-Anh-202** | Lee-A08 |
| Seat admin block/unblock, admin users status, bookings list/filter | **Lee-A08** | T-Anh-202 |
| Booking workflow: hold/confirm/expire (06-concurrency), payment mock, cancellation policy + refund, CancellationRecord | **Lee-A08** | T-Anh-202 |
| PDF ticket + QR, ticket verify endpoint, email adapter (dev mode rõ ràng) | **Lee-A08** | T-Anh-202 |
| Admin reports revenue + CSV, dashboard aggregate | **T-Anh-202** | Lee-A08 |
| Test từng module theo phân công (UT/IT kèm module) | người phụ trách module | người còn lại |

### Giai đoạn 3 — Frontend
| Màn hình | Phụ trách | Review |
|---|---|---|
| Customer: tìm chuyến, chi tiết chuyến, sơ đồ ghế, passenger form, checkout, giữ ghế countdown UX | **Lee-A08** | T-Anh-202 |
| Customer: lịch sử booking/chi tiết, profile, tải vé, hủy | **T-Anh-202** | Lee-A08 |
| Admin: dashboard, quản lý xe/tuyến/chuyến/ghế, booking, khách hàng, policy, báo cáo | **T-Anh-202** | Lee-A08 |

### Giai đoạn 4 — Tích hợp & kiểm thử
- E2E critical flows + concurrency booking tests (06 §5), permission tests: **cả hai**, phân nửa theo module mình làm; co-author commits chỉ khi cả hai cùng làm và đồng ý (HUONG_DAN §4).
- Responsive desktop/mobile kiểm tra chéo.

### Giai đoạn 5 — Hoàn thiện
- README/.env.example/tài liệu API/checklist: **T-Anh-202**; screenshots nếu yêu cầu: **Lee-A08**; review chéo.

## Cân bằng & chống giả mạo
- Số commit phản ánh công việc thực; không chia nhỏ commit vô nghĩa để đủ số lượng (03 §7).
- Mỗi PR ghi rõ người phụ trách, test đã chạy + kết quả, branch; báo cáo giai đoạn theo HUONG_DAN §10 với author/account/push thực tế.
- Trước commit: xác nhận 4 câu hỏi HUONG_DAN §2 (ai làm, username, email verified, đã kiểm tra chưa) — chưa rõ thì để working tree, không tự chọn danh tính.

## Cần xác nhận trước khi bắt đầu
1. Hai thành viên xác nhận phân công trên là phù hợp năng lực/thời gian thực tế.
2. Lee-A08 cung cấp GitHub username + email đã xác minh; xác thực GitHub account thứ hai trên máy (`gh auth login/switch`) trước push của Lee-A08.
3. Thứ tự ưu tiên module nếu thời gian không cho phép làm hết.
