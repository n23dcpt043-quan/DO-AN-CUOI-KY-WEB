# BỘ TÀI LIỆU + SKILL CHO CLAUDE CODE

## Dự án
Website đặt vé xe khách trực tuyến cho **một công ty xe duy nhất**, làm đồ án học phần.

## Cách sử dụng
1. Giải nén toàn bộ ZIP vào thư mục gốc dự án.
2. Mở chính thư mục dự án bằng Claude Code.
3. Đọc `01_SRS_YEU_CAU_NGHIEP_VU.md`, `02_CLAUDE_CODE_INSTRUCTIONS.md`, `03_GIT_GITHUB_2_THANH_VIEN.md` và `04_ACCEPTANCE_CHECKLIST.md`.
4. Claude Code cần đọc các Skill trong `.claude/skills/`. Claude Code sẽ tự phát hiện Skill theo mô tả trong từng `SKILL.md`; khi cần, yêu cầu Claude dùng Skill tương ứng.
5. Gửi prompt khởi động ở cuối file này.

## Prompt khởi động
Hãy đọc toàn bộ tài liệu Markdown trong thư mục gốc và các Skill trong `.claude/skills/`. Trước tiên chỉ thực hiện giai đoạn khảo sát: kiểm tra cấu trúc dự án, môi trường, Git/GitHub và các yêu cầu còn thiếu; đề xuất kiến trúc, ERD, API, phân công hai thành viên và kế hoạch triển khai. Chưa viết hoặc ghi đè code, chưa tạo commit, chưa push và chưa tạo repository cho đến khi tôi xem và xác nhận báo cáo.

## Lưu ý về Superpowers
Bộ ZIP đã có các Skill chuyên biệt được đặt trong `.claude/skills/`. Superpowers là bộ Skill/plugin bên ngoài, không được giả định là đã cài chỉ vì có file hướng dẫn. Nếu muốn dùng Superpowers, hãy cài từ nguồn chính thức/Marketplace trong Claude Code và kiểm tra nó đã hoạt động. Không cài từ nguồn không rõ ràng.

## Nguyên tắc
- Không tạo chức năng giả hoặc nút bấm không hoạt động.
- Không tự nhận đã kiểm thử, push, tạo PR hoặc deploy nếu chưa thực sự xác minh.
- Không commit secret, `.env`, token hoặc mật khẩu.
- Không giả mạo đóng góp GitHub của thành viên.
