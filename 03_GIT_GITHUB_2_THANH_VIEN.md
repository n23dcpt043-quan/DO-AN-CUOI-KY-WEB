# QUY TRÌNH GIT/GITHUB — 1 MÁY, 1 CLAUDE CODE, 2 TÀI KHOẢN

## Mục tiêu
Hai thành viên làm chung một máy tính và một phiên Claude Code, dùng hai tài khoản GitHub riêng, cùng đóng góp vào một repository.

## Phân biệt hai danh tính
- Git author (`user.name`, `user.email`) ghi nhận tác giả trong commit.
- GitHub authentication (`gh auth status`) xác định tài khoản có quyền push.
- Đổi Git author không đổi tài khoản xác thực.
- Không giả mạo commit của người không thực hiện phần việc.
- Mỗi thành viên phải thực sự tham gia, xem xét và xác nhận phần việc được ghi nhận.

## Khảo sát ban đầu
Chạy:
```bash
git --version
gh --version
gh auth status
git status
git remote -v
git config --local --get user.name
git config --local --get user.email
```
Nếu chưa đăng nhập, hướng dẫn thành viên đăng nhập bằng `gh auth login`. Không yêu cầu gửi password, token hoặc OTP cho Claude.

## Repository và quyền
Một thành viên tạo repository và mời tài khoản thứ hai làm collaborator. Xác nhận repository owner, tên repo và Public/Private trước khi tạo. Không tự đổi visibility.

## Cấu hình author theo người thực hiện
Chỉ cấu hình local trong repository:
```bash
git config --local user.name "TEN_THANH_VIEN_1"
git config --local user.email "EMAIL_DA_XAC_MINH_1"
```
hoặc:
```bash
git config --local user.name "TEN_THANH_VIEN_2"
git config --local user.email "EMAIL_DA_XAC_MINH_2"
```
Trước commit, xác nhận người thực hiện và kiểm tra:
```bash
git config --local user.name
git config --local user.email
git status
git diff --staged
```
Không tự chuyển author chỉ để chia đều số commit. Nếu cả hai thực sự cùng làm, có thể dùng `Co-authored-by` sau khi cả hai xác nhận.

## Hai tài khoản xác thực trên cùng máy
Kiểm tra phiên bản GitHub CLI và trợ giúp thực tế:
```bash
gh auth --help
gh auth status
```
Dùng `gh auth login`/`gh auth switch` nếu phiên bản hỗ trợ. Trước push phải kiểm tra tài khoản đang active. Không giả định cú pháp chưa xác minh. Nếu chưa thể chuyển đúng tài khoản an toàn, dừng và hướng dẫn người dùng thao tác đăng nhập.

## Branch và quy trình
- `main`: bản ổn định.
- `develop`: nhánh tích hợp nếu nhóm dùng.
- `feature/*`: chức năng.
- `fix/*`: sửa lỗi.

Mỗi chức năng:
1. Xác nhận thành viên phụ trách thực tế.
2. Tạo/chuyển branch.
3. Code và test.
4. Thành viên phụ trách review thay đổi.
5. Stage đúng file và xem diff.
6. Đặt author đúng.
7. Commit có ý nghĩa.
8. Xác minh tài khoản GitHub active.
9. Push branch.
10. Tạo PR và ghi rõ thay đổi/test.
11. Merge sau khi có review/chấp thuận theo quy định nhóm.

## Commit
Ví dụ:
```text
feat: implement user registration
feat: implement trip search
feat: add seat selection
fix: prevent duplicate seat booking
test: add booking service tests
docs: update setup guide
```
Không commit rỗng, không tạo commit giả, không chỉnh ngày commit, không chia nhỏ vô nghĩa để tăng số lượng. Nếu rubric yêu cầu số commit tối thiểu, đạt bằng các thay đổi thực chất.

## Bảo mật
Không commit `.env`, `.env.local`, token, API key, password, database dump nhạy cảm, `node_modules`, build output hoặc log. Duy trì `.gitignore`. Nếu secret đã push, dừng, báo người dùng và hướng dẫn thu hồi/rotate secret.

## Cần xin xác nhận riêng
- Tạo repository hoặc chọn Public/Private.
- Mời/thay đổi collaborator.
- Merge PR.
- Xóa repository/remote branch.
- Force push.
- Rewrite lịch sử đã push.
- Thao tác có thể ghi đè/mất công việc.
- Push thay đổi lớn chưa được thành viên phụ trách kiểm tra.

## Báo cáo
Mỗi giai đoạn ghi rõ người phụ trách thực tế, branch, file thay đổi, test, commit hash/message, author, tài khoản push, link PR/repo và lỗi còn lại. Không báo đã push/merge nếu chưa xác minh.
