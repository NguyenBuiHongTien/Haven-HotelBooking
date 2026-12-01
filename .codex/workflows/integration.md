# Thay đổi tích hợp HotelManagement

## Đọc đúng phạm vi

Đọc [kiến trúc](../architecture.md), [hợp đồng hiện có](../../docs/HOTEL-INTEGRATION.md), CDS, handler và adapter liên quan. Nếu cần xác minh upstream, đọc route `hotelBookingRoutes.js`, `bookingService.js`, `integrationBooking.js` và test trong repository HotelManagement đã xác định; không mặc định tài liệu cũ hoặc container phản ánh mã nguồn mới.

## Hợp đồng cần bảo toàn

- Base URL cấu hình là URL gốc; adapter tự nối `/api/integrations/hotel-booking`.
- GET `/rooms`: danh mục; không bảo đảm lịch trống.
- GET `/rooms/available?checkIn=...&checkOut=...&guests=...`: phòng còn trống; không giữ phòng.
- POST `/bookings`: payload chuẩn hóa, Idempotency-Key=requestId, không gửi accessToken của khách/giá/status/createdBy.
- GET `/bookings/:bookingId`: trạng thái hiện tại sau khi CAP xác minh khóa của khách.
- POST `/bookings/:bookingId/cancel`: upstream quyết định quyền hủy tại thời điểm xử lý.
- ObjectId phòng/booking là chuỗi 24 ký tự; requestId là UUID. Không đổi lẫn các mã này hoặc nhầm reference với bookingId.
- Mapping phòng: roomId→ID, roomType.name→type, nightlyRate→price, amenities mảng→chuỗi hiển thị.
- GET sau POST/replay để không hiển thị trạng thái xác nhận cũ như trạng thái hiện tại.

## Khi thực hiện

1. Xác định ví dụ request/response và tình huống lỗi đang cần thay đổi; dùng dữ liệu giả.
2. Chỉ sửa những lớp bị ảnh hưởng. Nếu đổi trường công khai, đối chiếu CDS, normalize, receipt, React và test.
3. Giữ timeout và xử lý JSON không hợp lệ. Không log Authorization hoặc raw payload để debug.
4. Với lỗi mạng sau commit, kiểm chứng yêu cầu vẫn tồn tại, retry cùng key và chỉ có một booking. Không bỏ qua lỗi để trả receipt giả.
5. Chạy mock HTTP test khi đổi hành vi adapter/handler. Chạy tích hợp thật nếu thay đổi cần kiểm tra transaction/upstream và môi trường thử nghiệm sẵn sàng.
6. Cập nhật hợp đồng chịu ảnh hưởng; báo rõ kiểm chứng nguồn, test giả lập, test MongoDB và bản đang chạy là những lớp khác nhau.

Không cần tạo API mới nếu hợp đồng hiện có giải quyết được yêu cầu. Không sửa route nhân viên hoặc mở quyền receptionist chỉ để CAP gọi được API dịch vụ.
