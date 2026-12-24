# CHECKLIST NGHIỆM THU

Đánh dấu chỉ sau khi đã kiểm chứng.

## Tài liệu và thiết kế
- [ ] Đối chiếu SRS với rubric/đề bài gốc.
- [ ] Có kiến trúc được duyệt.
- [ ] Có ERD và data dictionary.
- [ ] Có API specification.
- [ ] Có ma trận truy vết yêu cầu và test.

## Database
- [ ] PostgreSQL kết nối được.
- [ ] Prisma schema hợp lệ.
- [ ] Migration chạy từ database mới.
- [ ] Seed chạy được và tạo dữ liệu mẫu.
- [ ] Có index/unique constraint phù hợp.
- [ ] Chống giữ/đặt trùng ghế được kiểm thử đồng thời.

## Backend
- [ ] Auth và phân quyền CUSTOMER/ADMIN.
- [ ] CRUD xe, tuyến, chuyến.
- [ ] Tìm kiếm chuyến.
- [ ] Sơ đồ/availability ghế.
- [ ] Booking tối đa 5 ghế.
- [ ] Giữ ghế 10 phút và giải phóng khi hết hạn.
- [ ] Thanh toán mô phỏng có kiểm tra server-side.
- [ ] Lịch sử booking.
- [ ] Hủy vé theo chính sách.
- [ ] PDF/QR xác minh được.
- [ ] Email có cấu hình và xử lý lỗi rõ ràng.

## Frontend
- [ ] Responsive.
- [ ] Tìm chuyến và xem chi tiết.
- [ ] Chọn ghế, nhập hành khách, đặt vé.
- [ ] Thanh toán mô phỏng.
- [ ] Xem lịch sử và tải vé.
- [ ] Admin dashboard dùng dữ liệu thật.
- [ ] Không có nút không hoạt động.
- [ ] Có trạng thái loading/empty/error.

## Chất lượng
- [ ] Lint/typecheck pass.
- [ ] Unit/integration tests pass.
- [ ] Luồng end-to-end quan trọng pass.
- [ ] Kiểm thử quyền truy cập.
- [ ] Kiểm thử booking đồng thời.
- [ ] Không lộ secret trong repo.
- [ ] README và `.env.example` đầy đủ.
- [ ] Có hướng dẫn backup/deploy nếu yêu cầu.

## GitHub và nhóm
- [ ] Repository đúng owner và visibility.
- [ ] Hai thành viên có quyền truy cập.
- [ ] Branch strategy được sử dụng.
- [ ] Commit có ý nghĩa, đúng tác giả thực tế.
- [ ] PR có mô tả và kết quả test.
- [ ] Không có commit giả/giả mạo tác giả.
- [ ] README ghi phân công và đóng góp thực tế.
