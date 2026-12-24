# Website đặt vé xe khách – một nhà xe

Monorepo: `backend/` (Express + Prisma + PostgreSQL) và `frontend/` (Next.js). Thanh toán **mô phỏng**, không có giao dịch tiền thật.

## Chạy nhanh trên Windows (PowerShell)
1. Cài **PostgreSQL**, tạo database `datve` (và `datve_test` nếu muốn chạy test tích hợp). Không gửi mật khẩu DB cho ai.
2. Backend: xem `backend/README.md` (`copy .env.example .env`, sửa giá trị, `npx prisma generate`, `npx prisma migrate deploy`, `npm run db:seed`, `npm run dev`).
3. Frontend: xem `frontend/README.md` (`npm install`, `npm run dev`).
4. Đăng nhập admin bằng tài khoản bạn đặt ở `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`.

## Git (2 thành viên)
Gói này **chưa commit/push gì**. Đề nghị: đặt `backend/` vào nhánh `feature/backend` (author Lee-A08) và `frontend/` vào `feature/frontend` (author T-Anh-202), mỗi người xem lại phần mình rồi mới commit bằng danh tính của chính mình. Không commit `.env`.

## Ma trận yêu cầu → hiện thực → kiểm chứng
| Yêu cầu SRS | Hiện thực | Kiểm chứng |
|---|---|---|
| Đăng ký/đăng nhập/đăng xuất/refresh, hồ sơ | `routes/auth.ts`, `services/auth.ts`; `/login`, `/register`, `/account` | `tests/auth.test.ts` (12) |
| RBAC CUSTOMER/ADMIN, khóa tài khoản | `middleware/auth.ts` | `tests/auth.test.ts` |
| Tìm chuyến, chi tiết, sơ đồ ghế | `routes/public.ts`; `/search`, `/trips/[id]` | `booking.test.ts`, e2e |
| Chọn ≤5 ghế, thông tin hành khách | `services/booking.ts`, trigger DB, `SeatMap` | `booking.test.ts`, `frontend.test.tsx` |
| Giữ ghế 10 phút + giải phóng | `expireStaleHolds`, `maintenance.ts` | `booking.test.ts` (5 test) |
| Không bán trùng ghế | `FOR UPDATE` + partial unique index | test đồng thời (8 người/1 ghế; chéo thứ tự), e2e HTTP |
| Giá do server tính | `Trip.price × số ghế` | `booking.test.ts`, e2e |
| Thanh toán mô phỏng, idempotent | `pay()` | `booking.test.ts` (7 test) |
| Hủy theo chính sách, hoàn tiền mô phỏng, lịch sử hủy | `cancel()`, `CancellationRecord` | `booking.test.ts` (7 test), `policy-mailer.test.ts` |
| Vé PDF + QR xác minh được | `services/ticket.ts`, `/tickets/verify/:code` | `booking.test.ts`, e2e |
| Email (dev rõ ràng / smtp) | `services/mailer.ts` | `policy-mailer.test.ts` (SMTP giả lập, chưa thử SMTP thật) |
| Admin: dashboard, xe, tuyến, chuyến, ghế, booking, khách, chính sách, báo cáo/CSV | `routes/admin.ts`; `/admin/*` | `tests/admin.test.ts` (9) |
| Không sửa chuyến đã có booking | `TRIP_HAS_BOOKINGS` | `admin.test.ts` |

## Kết quả kiểm thử đã chạy (sandbox: Node 22, PostgreSQL 16)
- Backend: `tsc --noEmit` và `eslint` đạt; `vitest` 91/91 đạt (gồm test trên PostgreSQL thật + ràng buộc DB bằng PGlite).
- Frontend: `tsc --noEmit` và `eslint` đạt; `vitest` 5/5; `next build` đạt (20 route).
- E2E qua HTTP với cả hai server: 28/28.

## Chưa kiểm chứng / hạn chế (nói rõ)
- **Giao diện chưa được mở bằng trình duyệt thật** (sandbox không có): chưa kiểm tra trực quan, responsive, luồng bấm chuột. Chỉ có test component, build và gọi HTTP.
- `prisma migrate dev` chưa chạy được ở sandbox (không tải được engine); migration được viết tay theo quy ước Prisma và áp dụng bằng `psql` vào PostgreSQL 16. Nếu Prisma báo drift, dán lỗi để sửa.
- SMTP thật chưa thử. Hướng dẫn deploy/backup có ở `docs/HUONG_DAN_DEPLOY_BACKUP.md` nhưng chưa thử trên máy chủ thật. Bảng đối chiếu checklist: `docs/TRANG_THAI_NGHIEM_THU.md`.
- `npm audit` backend còn 4 mức cao, đều nằm trong chuỗi công cụ Prisma CLI (deepmerge-ts, effect); zod đã nâng lên v4. Frontend: 0.
- Dự án dùng TypeScript 5.x (typescript-eslint chưa hỗ trợ TS 7).
- Chưa đối chiếu `docs/design/*` và rubric gốc; chưa có yêu cầu SSR/SSG/ISR/Server Actions/số commit nào được khẳng định.
- Hoàn tiền "SUCCESS" cho `CancellationRecord.refundStatus` nghĩa là *không có khoản nào cần hoàn*; `REFUNDED` là có hoàn (mô phỏng).
