# Trạng thái nghiệm thu (theo `04_ACCEPTANCE_CHECKLIST.md`)
`[x]` = đã kiểm chứng bằng lệnh/test thật trong sandbox (Node 22, PostgreSQL 16). `[ ]` = chưa kiểm chứng hoặc chưa làm.

## Tài liệu và thiết kế
- [ ] Đối chiếu SRS với rubric/đề bài gốc (chưa có rubric)
- [ ] Kiến trúc được duyệt / ERD + data dictionary / API spec dạng tài liệu thiết kế (chưa đọc `docs/design/*`; API được mô tả ở `backend/README.md`)
- [x] Ma trận truy vết yêu cầu ↔ hiện thực ↔ test: xem `README.md` gốc

## Database
- [x] PostgreSQL kết nối được (`/health/db`, test)
- [x] Prisma schema hợp lệ (`prisma validate`; client sinh được; toàn bộ test truy vấn qua Prisma)
- [x] Migration chạy từ database mới (áp dụng bằng `psql` vào 2 database rỗng) — [ ] chưa chạy qua `prisma migrate deploy`/`dev`
- [x] Seed chạy được, idempotent (chạy 2 lần vẫn 28 chuyến)
- [x] Index/unique constraint phù hợp (kể cả partial unique index) – test ràng buộc
- [x] Chống giữ/đặt trùng ghế được kiểm thử đồng thời (nhiều kết nối thật)

## Backend
- [x] Auth và phân quyền CUSTOMER/ADMIN
- [x] CRUD xe, tuyến, chuyến
- [x] Tìm kiếm chuyến
- [x] Sơ đồ/availability ghế
- [x] Booking tối đa 5 ghế (API + trigger DB)
- [x] Giữ ghế 10 phút và giải phóng khi hết hạn
- [x] Thanh toán mô phỏng kiểm tra phía server, idempotent
- [x] Lịch sử booking
- [x] Hủy vé theo chính sách (+ `CancellationRecord`)
- [x] PDF/QR; xác minh mã vé (đã kiểm tra PDF hợp lệ và endpoint xác minh; [ ] chưa quét thử mã QR bằng thiết bị)
- [x] Email: chế độ dev báo rõ không gửi; [ ] SMTP thật chưa thử (chỉ transport giả lập)

## Frontend
- [ ] Responsive (chưa mở bằng trình duyệt)
- [x] Có các trang: tìm chuyến, chi tiết, chọn ghế, hành khách, thanh toán mô phỏng, lịch sử, tải vé — build đạt, HTTP e2e đạt; [ ] chưa kiểm tra tương tác bằng trình duyệt
- [x] Admin dashboard dùng dữ liệu thật (API đọc từ DB)
- [ ] Không có nút không hoạt động (rà bằng đọc mã; chưa bấm thử bằng trình duyệt)
- [x] Có trạng thái loading/empty/error trong các trang

## Chất lượng
- [x] Lint pass (ESLint backend + frontend), typecheck pass
- [x] Unit/integration tests pass (backend 91, frontend 5)
- [x] Luồng end-to-end quan trọng pass (28 bước qua HTTP) — [ ] chưa có e2e trình duyệt (Playwright)
- [x] Kiểm thử quyền truy cập
- [x] Kiểm thử booking đồng thời
- [x] Không lộ secret trong gói (đã kiểm tra: không có `.env`; `.env.example` chỉ có placeholder)
- [x] README và `.env.example`
- [x] Có hướng dẫn backup/deploy (`docs/HUONG_DAN_DEPLOY_BACKUP.md`) — chưa thử trên máy chủ thật

## GitHub và nhóm
- [ ] Toàn bộ mục này **chưa thực hiện**: chưa tạo repo/branch/commit/PR trong phiên này. Làm theo `03_GIT_GITHUB_2_THANH_VIEN.md`, mỗi người commit phần của mình bằng danh tính của chính mình.
