# Hướng dẫn làm việc với HotelBooking

Áp dụng cho toàn bộ repository này. Giao tiếp với người dùng bằng tiếng Việt, giữ nguyên tên API và identifier trong code.

## Nhận diện dự án

- Thư mục tên `BookShop`, nhưng ứng dụng là Haven HotelBooking; không suy luận đây là dự án bán sách.
- React/Vite ở `app/hotel`; SAP CAP ở `srv`; SQLite cục bộ theo `.cdsrc.json`.
- HotelManagement là backend Express/MongoDB độc lập, thường ở `../Hotel-Management-System-main/backend`.
- React gọi CAP `/hotel`; CAP gọi `/api/integrations/hotel-booking` của HotelManagement.
- Đọc [bản đồ kiến trúc](.codex/architecture.md) khi cần xác định nơi sửa. Kiểm tra code hiện tại trước khi dùng thông tin từ tài liệu hoặc lịch sử chat.

## Những điều phải giữ đúng

- HotelManagement quyết định giá chính thức, sức chứa, lịch trống, booking và quyền hủy. Không fallback sang phòng mẫu hoặc xác nhận bằng SQLite khi API lỗi.
- SQLite `OnlineRequests` giữ yêu cầu khôi phục, hash khóa tra cứu và liên kết booking; các bảng `Rooms`/`Bookings` cũ là dữ liệu lịch sử.
- Commit yêu cầu khôi phục trước HTTP. Retry cùng payload và idempotency key; không coi timeout/5xx/429 là chắc chắn chưa tạo booking.
- Kiểm tra mã và khóa tra cứu trước khi gọi API chi tiết/hủy. Không coi biết bookingId hoặc số điện thoại là bằng chứng sở hữu.
- Không đưa `.env`, khóa dịch vụ, khóa tra cứu, payload khách hoặc database vào commit/log/ảnh chụp kiểm thử. Chỉ dùng ví dụ giả trong tài liệu.
- Không làm mất dữ liệu: không chạy `db:hotel`, seed, xóa database/volume hoặc deploy lại schema trên dữ liệu đang dùng để sửa lỗi thông thường. Dùng migration bổ sung và test riêng khi cần đổi schema.
- Không thay đổi hoặc khởi động HotelManagement chỉ vì đọc hướng dẫn này. Thực hiện khi nhiệm vụ cần và đã được cho phép; tuân thủ quyền filesystem/môi trường hiện có.
- Không tự tạo tài khoản, booking thật, bật bán phòng, gửi email hoặc triển khai chỉ để kiểm chứng một thay đổi chưa cần các thao tác đó.

## Cách chọn quy trình

- Sửa adapter/API CAP: [tích hợp API](.codex/workflows/integration.md).
- Sửa đặt, tra cứu, hủy, ngày, trạng thái hoặc dữ liệu khách: [quy tắc booking](.codex/booking-rules.md).
- Chọn kiểm thử và chẩn đoán môi trường: [kiểm chứng](.codex/workflows/verification.md).
- Tính năng mới hoặc thay đổi nhiều lớp: [phát triển](.codex/workflows/development.md).
- Nâng cấp theo giai đoạn: [định hướng phát triển](.codex/roadmap.md); đây không phải lệnh tự động thực hiện toàn bộ backlog.
- Skills dùng lại nằm ở `.agents/skills/`: `hotel-api-integration`, `booking-workflow`, `verify-hotelbooking`. Chỉ đọc skill phù hợp với nhiệm vụ.

## Lệnh và kiểm chứng

Chạy từ gốc repository, ưu tiên `npm.cmd` trên PowerShell:

```powershell
npm.cmd run test:hotel
npm.cmd run build:hotel
npm.cmd start
npm.cmd run dev:hotel
```

- `test:hotel` dùng server HTTP giả lập và SQLite trong bộ nhớ, không cần HotelManagement/Docker.
- `build:hotel` build React, không thay thế kiểm thử trình duyệt.
- `start` đọc `.env`, bổ sung bảng tích hợp và mặc định phục vụ cổng 4004; Vite mặc định 5173.
- `test:integration` cần mã nguồn/dependency HotelManagement và MongoDB replica set thử nghiệm. Đọc điều kiện trong quy trình kiểm chứng trước khi chạy.
- Chọn test theo rủi ro thay đổi; sửa tài liệu thuần túy chỉ cần kiểm tra nội dung, đường dẫn và lệnh. Không chạy test tích hợp cho mọi chỉnh sửa nhỏ.

## Hoàn thành một nhiệm vụ

- Sửa đúng phạm vi, giữ phong cách file hiện tại và các thay đổi của người dùng; không refactor diện rộng nếu không cần.
- Khi thay đổi hợp đồng API, kiểm tra đồng thời CDS, handler, adapter, React và test liên quan; cập nhật tài liệu chịu ảnh hưởng.
- Báo rõ đã đổi gì, lý do, kiểm chứng thực sự đã chạy và phần còn thiếu. Phân biệt mock, MongoDB thật và bản server đang triển khai.
- Không ghi token, dữ liệu khách hoặc kết luận vận hành chưa kiểm chứng vào tài liệu lâu dài.
