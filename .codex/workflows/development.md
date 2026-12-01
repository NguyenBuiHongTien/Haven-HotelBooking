# Phát triển và nâng cấp

## Bắt đầu từ hành vi

Xác định người dùng nào bị ảnh hưởng, ví dụ trước/sau và tiêu chí chấp nhận. Với thay đổi nhiều bước, dùng [mẫu task](../templates/task.md). Nếu yêu cầu đã rõ, tiến hành trong phạm vi được giao; không hỏi lại các chi tiết có thể suy ra từ code.

Đọc [kiến trúc](../architecture.md) và [quy tắc booking](../booking-rules.md) khi thay đổi đi qua các ranh giới này. Chọn một phần nhỏ có thể kiểm chứng đầu-cuối; không tự làm thêm backlog.

## Chọn nơi sửa

- UI: giữ giao diện tiếng Việt, trạng thái loading/empty/error rõ ràng, thao tác bàn phím và form validation. Không hiện chi tiết hệ thống nội bộ nếu không giúp khách quyết định.
- Backend: giữ business source ở HotelManagement, CAP điều phối và kiểm tra quyền website. Không thêm business rule khác upstream mà không xác định đó là chính sách mới.
- Dữ liệu: migration bổ sung có đường nâng cấp cho SQLite cũ; kiểm tra idempotent startup và giữ yêu cầu pending có thể khôi phục.
- Dependencies: chỉ thêm khi giải quyết nhu cầu thực; cập nhật lockfile bằng công cụ nếu dependency thay đổi. Không đổi framework chỉ để sửa một lỗi nhỏ.
- API/schema: làm rõ tương thích cũ và mới trước khi đổi tên trường, request/response hoặc reference.

## Kết thúc

Chạy kiểm tra theo [verification.md](verification.md). Cập nhật README/hợp đồng/quy tắc gần thay đổi; tránh sao chép nhiều bản tài liệu cùng nội dung. Báo điều đã làm, bằng chứng kiểm chứng và giới hạn còn lại. Không đánh dấu roadmap đã hoàn tất nếu chưa có bằng chứng đáp ứng tiêu chí.
