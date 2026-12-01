---
name: hotel-api-integration
description: Sửa hoặc đối chiếu tích hợp giữa CAP HotelBooking và API HotelManagement; dùng khi thay đổi endpoint, mapping, xác thực dịch vụ, timeout hoặc idempotency của adapter.
---

# Tích hợp API HotelBooking

1. Đọc `AGENTS.md` ở gốc repository và `.codex/workflows/integration.md`; xác định hợp đồng thực đang được dùng, không dựa riêng vào chat cũ.
2. Theo dấu endpoint liên quan từ React/CDS tới handler và `srv/integrations/hotel-management.js`. Chỉ đọc mã nguồn upstream khi cần xác minh; sửa repository kia phải nằm trong phạm vi nhiệm vụ và quyền môi trường.
3. Giữ ranh giới service key/khóa khách, ObjectId/UUID/reference, transaction cục bộ trước HTTP và retry cùng payload/key. Không chuyển toàn bộ response chứa dữ liệu khách ra UI.
4. Sửa các lớp thực sự bị ảnh hưởng; chọn mock HTTP test hoặc test tích hợp thật theo `.codex/workflows/verification.md`.
5. Báo hợp đồng đã đổi, tình huống lỗi đã kiểm tra và phần tương thích upstream chưa xác minh. Cập nhật tài liệu gần thay đổi.

Các đường dẫn trên tính từ gốc repository. Không dùng quy trình này để tự tạo tài khoản khách, mở quyền nhân viên hoặc seed database.
