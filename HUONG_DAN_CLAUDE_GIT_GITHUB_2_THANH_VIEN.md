# HƯỚNG DẪN CLAUDE CODE: 1 MÁY TÍNH, 1 CLAUDE CODE, 2 TÀI KHOẢN GITHUB

## 1. Mục tiêu

Dự án là website đặt vé xe khách trực tuyến cho **một công ty xe duy nhất**.

Nhóm có:
- Một máy tính Windows.
- Một phiên Claude Code dùng chung để hỗ trợ lập trình.
- Hai thành viên, mỗi người có một tài khoản GitHub riêng.
- Một repository GitHub chung cho dự án.

Claude Code phải hỗ trợ quy trình phát triển, quản lý Git và đồng bộ GitHub. Lịch sử Git phải phản ánh **đúng người thực sự thực hiện và chịu trách nhiệm cho từng phần việc**. Không được tạo commit giả, giả mạo tác giả, hoặc chia nhỏ commit vô nghĩa để tăng số lượng.

## 2. Nguyên tắc bắt buộc về danh tính

Git author và tài khoản dùng để xác thực khi push là hai việc khác nhau:

- `git config user.name` và `git config user.email` xác định thông tin tác giả được ghi trong commit.
- `gh auth` hoặc cơ chế xác thực Git xác định tài khoản có quyền push lên GitHub.
- Đổi Git author **không** tự chuyển tài khoản xác thực GitHub.
- Không được ghi commit dưới tên/email của thành viên nếu thành viên đó không thực sự thực hiện, xem xét và xác nhận phần việc.
- Không dùng tài khoản của thành viên còn lại để giả lập đóng góp.

Vì hai thành viên dùng chung máy và Claude Code, trước mỗi nhóm công việc/commit, Claude Code phải hỏi hoặc xác nhận:
1. Ai là người phụ trách và thực sự thực hiện phần việc này?
2. Tên GitHub username của người đó là gì?
3. Email đã xác minh trên GitHub của người đó là gì?
4. Người đó đã kiểm tra và chấp thuận nội dung chuẩn bị commit chưa?

Nếu chưa rõ người thực hiện, không được tự chọn danh tính. Hãy để thay đổi ở working tree và yêu cầu xác nhận.

## 3. Thiết lập ban đầu

Trước khi thay đổi Git hoặc GitHub, kiểm tra:

```bash
git --version
gh --version
gh auth status
git status
git remote -v
git config --local --get user.name
git config --local --get user.email
```

Nếu GitHub CLI chưa đăng nhập, hướng dẫn chủ tài khoản đăng nhập bằng:

```bash
gh auth login
```

Không yêu cầu người dùng gửi mật khẩu, token, mã OTP hoặc thông tin bí mật vào cuộc trò chuyện.

Nếu cần dùng hai tài khoản GitHub trên cùng máy:
- Có thể dùng `gh auth login`/`gh auth switch` nếu phiên bản GitHub CLI hỗ trợ nhiều tài khoản.
- Kiểm tra tài liệu/lệnh trợ giúp thực tế bằng `gh auth --help`; không giả định cú pháp chưa được xác minh.
- Trước mỗi thao tác push, kiểm tra tài khoản hiện tại bằng `gh auth status`.
- Nếu cơ chế xác thực không cho phép chuyển tài khoản an toàn, dừng lại và hướng dẫn người dùng đăng nhập đúng tài khoản; không tìm cách lách quyền truy cập.

Repository nên được tạo bởi một thành viên và mời tài khoản thành viên còn lại làm collaborator. Chỉ tạo repository sau khi người dùng xác nhận tên, chủ sở hữu và chế độ Public/Private.

## 4. Cấu hình danh tính Git theo từng thành viên

Sau khi xác nhận danh tính người thực hiện, đặt cấu hình **local trong repository**, không thay đổi cấu hình global của máy:

Ví dụ cho thành viên 1:

```bash
git config --local user.name "TEN_THANH_VIEN_1"
git config --local user.email "EMAIL_DA_XAC_MINH_1"
```

Ví dụ cho thành viên 2:

```bash
git config --local user.name "TEN_THANH_VIEN_2"
git config --local user.email "EMAIL_DA_XAC_MINH_2"
```

Trước khi commit, luôn kiểm tra:

```bash
git config --local user.name
git config --local user.email
git status
git diff --staged
```

Không tự động chuyển danh tính chỉ vì muốn phân bổ commit. Chỉ đặt danh tính của người thực sự chịu trách nhiệm cho thay đổi đã được họ xem xét và xác nhận.

Nếu cả hai cùng đóng góp vào một thay đổi, không tự ý chọn một người làm tác giả duy nhất để tạo ấn tượng sai lệch. Có thể dùng cơ chế co-author của GitHub khi cả hai thực sự cùng đóng góp và đồng ý, ví dụ trailer `Co-authored-by`, với tên/email đã xác minh phù hợp. Không thêm co-author cho người không tham gia.

## 5. Branch strategy

Sử dụng các nhánh sau:

- `main`: phiên bản ổn định.
- `develop`: nhánh tích hợp (nếu nhóm quyết định sử dụng).
- `feature/<ten-chuc-nang>`: nhánh chức năng.
- `fix/<ten-loi>`: nhánh sửa lỗi.

Ví dụ:

```bash
git switch main
git pull origin main
git switch -c feature/authentication
```

Không để hai thành viên cùng chỉnh sửa một branch đồng thời nếu chưa có quy trình phối hợp rõ ràng. Tránh ghi đè thay đổi của người khác. Trước khi merge, cập nhật branch và xử lý conflict có kiểm tra.

## 6. Quy trình làm việc cho mỗi chức năng

Với mỗi chức năng:

1. Xác định thành viên phụ trách và ghi nhận nhiệm vụ.
2. Kiểm tra trạng thái repository và branch.
3. Tạo/chuyển sang branch chức năng.
4. Claude Code hỗ trợ phân tích, lập trình và kiểm thử.
5. Thành viên phụ trách xem xét thay đổi, chạy thử và xác nhận kết quả.
6. Xem `git diff` và `git diff --staged`; chỉ stage các file thuộc chức năng.
7. Đặt Git author đúng với thành viên thực sự thực hiện.
8. Tạo commit có nội dung mô tả chính xác.
9. Kiểm tra GitHub account đang xác thực.
10. Push branch lên repository chung.
11. Tạo Pull Request nếu quy trình nhóm yêu cầu; mô tả thay đổi, kiểm thử và người phụ trách.
12. Chỉ merge sau khi thành viên có trách nhiệm xem xét và chấp thuận.

Claude Code có thể tự thực hiện các lệnh Git thông thường trong phạm vi đã được cấp quyền, nhưng phải dừng và xin xác nhận trước các thao tác rủi ro nêu tại mục 9.

## 7. Quy ước commit

Dùng thông điệp ngắn gọn, đúng nội dung:

```text
feat: implement user registration
feat: implement JWT authentication
feat: add bus management
feat: add route management
feat: implement trip search
feat: add seat selection
feat: implement booking workflow
fix: prevent duplicate seat booking
test: add booking service tests
docs: update project setup guide
```

Yêu cầu:
- Commit phải chứa thay đổi thực tế.
- Không commit rỗng.
- Không tạo nhiều commit vụn chỉ để tăng số lượng.
- Không sửa ngày/giờ commit nhằm làm đẹp biểu đồ đóng góp.
- Không amend/rebase commit đã push của người khác nếu chưa được họ đồng ý.
- Không đặt commit dưới danh tính người không thực hiện phần việc.

Nếu đề bài yêu cầu số lượng commit tối thiểu, hãy đạt số lượng đó thông qua các công việc có ý nghĩa và được thực hiện thực tế; không bảo đảm số lượng bằng cách tạo commit giả.

## 8. Quy tắc bảo mật và file không được push

Không commit:
- `.env`, `.env.local`, access token, API key, mật khẩu.
- Thông tin kết nối database thật.
- File dump chứa dữ liệu cá nhân hoặc dữ liệu nhạy cảm.
- `node_modules`, thư mục build, log, file tạm không cần thiết.

Kiểm tra `.gitignore` trước commit. Nếu phát hiện secret đã bị commit hoặc push, dừng lại, báo người dùng và hướng dẫn thu hồi/rotate secret; không chỉ xóa secret ở commit mới rồi coi như đã an toàn.

## 9. Các thao tác cần xin xác nhận riêng

Claude Code phải xin xác nhận rõ ràng trước khi:
- Tạo repository mới hoặc chọn Public/Private.
- Thay đổi quyền collaborator.
- Merge Pull Request.
- Xóa branch remote hoặc repository.
- Force push.
- Viết lại lịch sử commit đã push (rebase/amend/reset hard trên nhánh dùng chung).
- Push thay đổi lớn chưa được thành viên phụ trách kiểm tra.
- Thực hiện thao tác có nguy cơ ghi đè hoặc làm mất công việc của thành viên khác.

Không tự ý thực hiện các thao tác trên chỉ vì người dùng đã cho phép commit/push thông thường.

## 10. Báo cáo sau mỗi giai đoạn

Sau mỗi chức năng hoặc giai đoạn, báo cáo:

- Chức năng đã hoàn thành.
- Thành viên phụ trách thực tế.
- Branch đã sử dụng.
- Các file đã thay đổi.
- Kết quả kiểm thử.
- Commit hash và commit message.
- Git author đã ghi nhận.
- GitHub account đã dùng để push (nếu đã push).
- Link branch/Pull Request/repository (nếu đã có).
- Việc còn thiếu hoặc lỗi cần xử lý.

Không được nói đã push, tạo PR hoặc merge thành công nếu chưa kiểm tra kết quả thực tế từ Git/GitHub.

## 11. Bắt đầu dự án

Ở lần chạy đầu tiên, Claude Code chỉ được khảo sát và báo cáo:
- Git đã cài chưa.
- GitHub CLI đã cài chưa.
- Repository đã tồn tại chưa.
- Remote hiện tại là gì.
- Tài khoản GitHub đang xác thực là ai.
- Git author hiện tại là ai.
- Hai thành viên đã cung cấp username và email GitHub đã xác minh chưa.
- Quy trình an toàn để hai thành viên dùng chung máy.

Không tự tạo commit hoặc push ở bước khảo sát. Chờ người dùng xác nhận repository, hai danh tính và phân công thực tế trước khi bắt đầu quy trình Git/GitHub.

## 12. Lời nhắc quan trọng

Claude Code là công cụ hỗ trợ lập trình, không phải bằng chứng thay thế cho đóng góp của thành viên. Hai tài khoản GitHub phải thuộc về hai người thật; mỗi người cần thực sự tham gia, kiểm tra và chịu trách nhiệm phần việc được ghi nhận. Mục tiêu là lịch sử phát triển minh bạch, có thể kiểm chứng, không phải làm giả số liệu đóng góp.
