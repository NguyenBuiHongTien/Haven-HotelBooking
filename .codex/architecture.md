# Kiến trúc và nơi sửa

## Ranh giới trách nhiệm

- React: biểu mẫu, kết quả tìm phòng, pending request, hiển thị receipt và canCancel.
- CAP: kiểm tra đầu vào, quyền tra cứu, lưu bền vững yêu cầu, điều phối gọi API và chọn trường trả về.
- HTTP adapter: URL/khóa dịch vụ, timeout, idempotency header và ánh xạ lỗi.
- HotelManagement: công bố phòng, giá, sức chứa, lịch, Guest, booking, hóa đơn và nghiệp vụ hủy/check-in/check-out.
- SQLite: lưu trữ hỗ trợ riêng của website; không phải bản sao lịch chính thức.

## Bản đồ mã nguồn

- [App.jsx](../app/hotel/src/App.jsx): giao diện và lời gọi CAP; pending payload được lưu tạm vào localStorage trước POST.
- [App.css](../app/hotel/src/App.css): giao diện; [vite.config.js](../app/hotel/vite.config.js) cấu hình dev proxy.
- [hotel-service.cds](../srv/hotel-service.cds): API công khai `/hotel`, Room view và BookingReceipt.
- [hotel-service.js](../srv/hotel-service.js): handler, normalize, local transaction, protect, resolve và receipt.
- [hotel-management.js](../srv/integrations/hotel-management.js): toàn bộ HTTP sang API dịch vụ.
- [hotel.cds](../db/hotel.cds): mô hình SQLite, bao gồm OnlineRequests và các entity lịch sử.
- [integration-storage.js](../scripts/integration-storage.js): tạo bảng tích hợp và bổ sung cột; không seed dữ liệu cũ.
- [start-hotel.js](../scripts/start-hotel.js), [server.js](../server.js): đọc môi trường, khởi động CAP và phục vụ React đã build.
- [hotel.test.js](../test/hotel.test.js): kiểm thử HTTP với upstream giả lập.
- [test-hotel-integration.js](../scripts/test-hotel-integration.js): kiểm thử hai backend với MongoDB thử nghiệm.

## Luồng tạo booking phải giữ

1. React tạo requestId và khóa tra cứu, giữ nguyên attempt trước khi gửi CAP.
2. CAP chuẩn hóa payload và commit OnlineRequests trong transaction riêng trước HTTP.
3. Adapter gửi POST `/bookings` với Idempotency-Key=requestId; không gửi khóa tra cứu của khách.
4. CAP lưu externalBookingId/reference, sau đó GET booking mới nhất.
5. CAP xác minh response và trả receipt có chọn lọc; React xóa pending khi nhận kết quả chắc chắn.

Mã khôi phục ban đầu vẫn phải tra cứu được sau khi reference đổi thành mã chính thức. Outcome của request không đồng nghĩa trạng thái lưu trú.

## Hệ thống bên cạnh

Đường dẫn HotelManagement là giả định mặc định, có thể khác hoặc không tồn tại. Không suy ra nó đang chạy, đúng nhánh hoặc chứa cùng dữ liệu với container. Khi kiểm tra tương thích, đọc route/service/test hiện có; khi cần sửa cả hai repository, xác định rõ phạm vi người dùng đã cho phép và quyền ghi thực tế.

URL và tên biến cấu hình xem [.env.example](../.env.example). Không sao chép giá trị thật vào bộ hướng dẫn.
