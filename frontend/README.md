# Frontend - Chuyến Việt (Next.js App Router + TypeScript + Tailwind CSS v4)

```powershell
npm install
copy .env.example .env.local      # NEXT_PUBLIC_API_URL trỏ tới backend (mặc định http://localhost:4000)
npm run dev                       # http://localhost:3000
npm run typecheck ; npm test ; npm run build ; npm start
```
Khách: `/` tìm chuyến → `/search` → `/trips/[id]` chọn ghế + nhập hành khách → `/bookings/[id]` thanh toán mô phỏng, hủy, tải PDF → `/bookings` lịch sử → `/account`. Xác minh vé (đích của mã QR): `/verify/[code]`.
Admin (`/admin/*`, cần role ADMIN): tổng quan, xe, tuyến, chuyến + khóa/mở ghế, đặt vé, khách hàng, chính sách hủy, báo cáo + CSV.

Ghi chú: token đăng nhập lưu ở `localStorage` (đơn giản cho đồ án); môi trường thật nên dùng cookie httpOnly.
Các trang hiện là client component gọi API thật; **chưa** dùng SSR/SSG/ISR/Server Actions có chủ đích (chưa có rubric để đối chiếu).
