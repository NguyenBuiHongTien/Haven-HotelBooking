---
name: booking-workflow
description: Sửa nghiệp vụ đặt, tra cứu, hủy và khôi phục booking của HotelBooking; dùng khi thay đổi ngày, thông tin khách, trạng thái, quyền hủy hoặc yêu cầu đang chờ kết quả.
---

# Luồng booking

1. Đọc `AGENTS.md` và `.codex/booking-rules.md` từ gốc repository. Xác định kết quả người dùng mong muốn và tình huống lỗi cụ thể.
2. Theo dấu một attempt qua React, OnlineRequests, HotelManagement và receipt. Phân biệt trạng thái yêu cầu với trạng thái booking, và mã khôi phục với mã booking chính thức.
3. Giữ quyền tra cứu trước upstream, hash khóa, commit local trước HTTP và pending qua lỗi không chắc chắn. Không tạo key mới để sửa lỗi timeout, không gộp danh tính bằng số điện thoại.
4. Kiểm tra các tình huống liên quan: mất phản hồi sau commit, replay sau hủy/check-in, hủy lặp, paid/quá hạn, sai khóa và payload thay đổi. Dùng `.codex/workflows/verification.md` để chọn kiểm chứng tương xứng.
5. Cập nhật thông báo UI và tài liệu khi hành vi đổi; báo bằng chứng, giới hạn môi trường và ảnh hưởng tương thích.

Tính năng mới như thanh toán hoặc tài khoản khách cần phạm vi riêng; skill này không tự cho phép gửi email, tạo booking nghiệp vụ hoặc sửa dữ liệu thật để thử.
