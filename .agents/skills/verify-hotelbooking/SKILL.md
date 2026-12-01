---
name: verify-hotelbooking
description: Kiểm chứng thay đổi hoặc chẩn đoán khả năng chạy HotelBooking; dùng khi cần chọn test, build, kiểm tra API hay luồng thủ công và phân biệt mock với tích hợp thật.
---

# Kiểm chứng HotelBooking

1. Đọc `AGENTS.md`, package.json và `.codex/workflows/verification.md` từ gốc repository; chọn kiểm tra theo thay đổi, không mặc định chạy mọi dịch vụ.
2. Phân biệt thiếu dependency/cấu hình, backend không chạy, danh sách phòng rỗng và lỗi hợp đồng API. Không in secret để xác minh cấu hình.
3. `npm.cmd run test:hotel` kiểm tra CAP với upstream giả; `npm.cmd run build:hotel` kiểm tra build React. Tài liệu thuần túy chỉ cần xác minh link/cú pháp/lệnh.
4. Chỉ chạy `test:integration` khi có MongoDB thử nghiệm hỗ trợ transaction và mã nguồn upstream phù hợp. Kiểm tra cô lập database và cleanup, không dùng seed hoặc database nghiệp vụ làm lối tắt.
5. Khi được giao chạy dự án, kiểm tra cổng, giữ tiến trình cần cho người dùng và không dừng tiến trình không do mình tạo. Chỉ thực hiện thao tác dữ liệu/gửi thông báo trong phạm vi đã cho phép.
6. Báo rõ lệnh và kết quả thực chạy, lớp kiểm chứng, điều chưa thử và tài nguyên thử nghiệm đã dọn. Không suy ra deploy mới hoặc Gmail thật hoạt động từ build/test giả lập.
