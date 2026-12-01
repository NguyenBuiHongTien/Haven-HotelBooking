# Bộ hướng dẫn Codex cho HotelBooking

Điểm vào là [AGENTS.md](../AGENTS.md). File đó chỉ dẫn chọn tài liệu theo nhiệm vụ; không cần đọc mọi tài liệu mỗi lần làm việc.

## Thành phần và cách dùng

- [config.toml](config.toml): cấu hình dự án tối thiểu, không cố định model hoặc cấp thêm quyền. Tùy client, project config cần dự án được tin cậy; chính sách quản trị vẫn có ưu tiên.
- [architecture.md](architecture.md): bản đồ code, nguồn dữ liệu và ranh giới hai backend.
- [booking-rules.md](booking-rules.md): quy tắc ngày, liên hệ, giá, trạng thái và khôi phục.
- [workflows/integration.md](workflows/integration.md): thay đổi hợp đồng/API và xử lý lỗi mạng.
- [workflows/verification.md](workflows/verification.md): chọn test, kiểm tra môi trường và kiểm thử thủ công.
- [workflows/development.md](workflows/development.md): cách triển khai tính năng/nâng cấp mà giữ luồng booking.
- [roadmap.md](roadmap.md): các giai đoạn đề xuất; không phải danh sách đã hoàn thành hoặc lệnh tự thực thi.
- [templates/task.md](templates/task.md): mẫu mô tả yêu cầu cho thay đổi nhiều bước.

Các file Markdown trong `.codex` là tài liệu hỗ trợ do dự án tự tổ chức; chúng không phải cơ chế tự chạy. Chúng được dùng qua chỉ dẫn trong AGENTS.md và skills. Không có hook, cron hoặc chương trình tự thay đổi dữ liệu.

Skills được đặt ở vị trí project `.agents/skills`, không phải `.codex/skills`:

- [hotel-api-integration](../.agents/skills/hotel-api-integration/SKILL.md)
- [booking-workflow](../.agents/skills/booking-workflow/SKILL.md)
- [verify-hotelbooking](../.agents/skills/verify-hotelbooking/SKILL.md)

## Ví dụ giao nhiệm vụ

- “Dùng $hotel-api-integration để đối chiếu API tìm phòng với HotelManagement và sửa mapping bị lệch.”
- “Dùng $booking-workflow để sửa khôi phục yêu cầu sau khi mất mạng; giữ nguyên idempotency key.”
- “Dùng $verify-hotelbooking để kiểm tra bản sửa và phân biệt kết quả mock với tích hợp thật.”

Skill có thể được chọn khi nhiệm vụ phù hợp hoặc được gọi bằng tên trên client hỗ trợ. Nếu chưa thấy skill mới, mở lại dự án/phiên theo cách client đang dùng hỗ trợ; không coi việc tạo file là bằng chứng mọi client đã nạp nó.

## Duy trì bộ hướng dẫn

Khi đổi hành vi thật, sửa tài liệu gần nội dung nhất và giữ AGENTS.md ngắn. Hợp đồng chi tiết đang có ở [HOTEL-INTEGRATION.md](../docs/HOTEL-INTEGRATION.md); không chép toàn bộ hợp đồng vào nhiều nơi.

Không thêm secret, dữ liệu khách, database, log hoặc dump HTTP thật. Không lưu số lượng phòng, trạng thái Docker hay số test như các sự thật cố định; chúng thay đổi theo môi trường.
