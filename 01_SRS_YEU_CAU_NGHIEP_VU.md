# ĐẶC TẢ YÊU CẦU — WEBSITE ĐẶT VÉ XE KHÁCH

## 1. Tổng quan
Xây dựng website đặt vé trực tuyến cho **một nhà xe duy nhất**. Hệ thống phục vụ khách hàng đặt vé và nhân viên quản trị vận hành nhà xe. Không xây dựng mô hình sàn giao dịch nhiều nhà xe.

## 2. Vai trò
- `CUSTOMER`: tìm chuyến, chọn ghế, đặt vé, thanh toán mô phỏng, xem/hủy vé theo chính sách.
- `ADMIN`: quản lý xe, tuyến, chuyến, ghế, đặt vé, khách hàng, chính sách hủy và báo cáo.

## 3. Chức năng khách hàng
1. Đăng ký, đăng nhập, đăng xuất, làm mới phiên đăng nhập.
2. Quản lý thông tin cá nhân.
3. Tìm chuyến theo điểm đi, điểm đến, ngày khởi hành.
4. Xem chi tiết chuyến: giờ đi/đến, thời lượng, xe, giá, ghế còn trống.
5. Xem sơ đồ ghế và chọn tối đa 5 ghế trong một booking.
6. Nhập thông tin hành khách cho từng ghế.
7. Tạo booking và giữ ghế trong 10 phút.
8. Thanh toán mô phỏng; không tích hợp giao dịch ngân hàng thật.
9. Xem lịch sử đặt vé và chi tiết booking.
10. Hủy vé theo chính sách; xem trạng thái/chi tiết hoàn tiền mô phỏng.
11. Tải vé PDF có mã QR hoặc mã vé có thể xác minh.
12. Nhận email xác nhận nếu cấu hình dịch vụ email; nếu chưa cấu hình phải có chế độ phát triển rõ ràng và không giả vờ đã gửi.

## 4. Chức năng quản trị
1. Dashboard với số liệu lấy từ database.
2. CRUD xe và cấu hình số ghế/loại xe.
3. CRUD tuyến đường.
4. CRUD chuyến xe, thời gian, xe, giá và trạng thái.
5. Quản lý ghế theo từng chuyến.
6. Xem/tìm kiếm/lọc booking.
7. Quản lý khách hàng và trạng thái tài khoản.
8. Cấu hình chính sách hủy.
9. Báo cáo doanh thu theo khoảng thời gian, tuyến, chuyến; xuất CSV nếu phù hợp.

## 5. Quy tắc nghiệp vụ
- Một booking tối đa 5 ghế.
- Trạng thái ghế theo chuyến: `AVAILABLE`, `HELD`, `BOOKED`, `BLOCKED`.
- Giữ ghế 10 phút. Khi hết hạn, booking chưa thanh toán phải hết hạn và ghế được giải phóng.
- Không được bán/giữ cùng một ghế cho hai booking còn hiệu lực.
- Kiểm tra trùng ghế ở backend và database; dùng transaction/locking hoặc cơ chế tương đương phù hợp PostgreSQL.
- Giá tiền phải được tính và xác minh ở server; không tin giá client gửi lên.
- Trạng thái booking gợi ý: `PENDING`, `CONFIRMED`, `CANCELLED`, `EXPIRED`, `COMPLETED`.
- Trạng thái payment gợi ý: `PENDING`, `SUCCESS`, `FAILED`, `EXPIRED`, `REFUNDED`.
- Chính sách hủy mặc định có thể cấu hình: trước giờ đi trên 24h hoàn 100%; 6–24h hoàn 50%; dưới 6h không hoàn; sau giờ khởi hành không hủy. Admin được thay đổi cho booking tương lai, không làm thay đổi hồi tố quyền lợi booking đã xác nhận.
- Không xóa/sửa dữ liệu chuyến đã có booking xác nhận theo cách làm sai lệch lịch sử.

## 6. Dữ liệu và ERD tối thiểu
Các bảng/nhóm thực thể:
- `User`
- `Bus`
- `Route`
- `Trip`
- `Seat` (ghế thuộc từng chuyến, không chỉ thuộc xe)
- `Booking`
- `BookingSeat` (liên kết booking và ghế; có thông tin hành khách/mã vé)
- `Payment` (có thể lưu nhiều lần thử thanh toán)
- `RefreshToken` nếu dùng refresh token
- `CancellationRecord`
- `SystemSetting`/`CancellationPolicy`

Dùng UUID cho khóa chính nếu phù hợp; tiền dùng Decimal/Numeric, không dùng floating point. Tạo index và unique constraints phù hợp. Cần bảo đảm một ghế không thể có hai booking active/confirmed chồng lấn. Claude phải giải thích cách đảm bảo ràng buộc này trong PostgreSQL.

## 7. Công nghệ đề xuất
- Frontend: Next.js App Router, TypeScript, Tailwind CSS.
- Backend: Node.js + Express + TypeScript (hoặc kiến trúc tương đương nếu được phê duyệt).
- Database: PostgreSQL + Prisma.
- Auth: bcrypt/argon2, access/refresh token hoặc session an toàn, RBAC.
- Validation: Zod.
- Testing: Vitest/Jest + Supertest/Playwright tùy tầng.
- PDF: thư viện phù hợp; QR: thư viện QR.
- Email: Nodemailer/Resend hoặc adapter tương đương; phải xử lý khi chưa có credentials.

## 8. Yêu cầu phi chức năng
- Responsive desktop/mobile.
- Validation client và server.
- Bảo mật password, auth, authorization, input validation, rate limiting cơ bản.
- Xử lý lỗi thống nhất, logging không lộ secret.
- Migration và seed chạy được.
- README có hướng dẫn cài đặt/chạy/test.
- `.env.example` chỉ chứa tên biến và giá trị placeholder.
- Không đưa dữ liệu thật hoặc secret lên GitHub.

## 9. Yêu cầu học phần
Claude phải đối chiếu rubric/đề bài gốc nếu người dùng cung cấp. Không tự khẳng định đã đáp ứng yêu cầu SSR/SSG/ISR, Server Actions, số lượng CRUD, số commit hoặc tiêu chí khác nếu chưa kiểm chứng. Những yêu cầu như SSR/SSG/ISR, Server Action, số lượng test/commit phải được ghi rõ trong ma trận truy vết và checklist nghiệm thu.
