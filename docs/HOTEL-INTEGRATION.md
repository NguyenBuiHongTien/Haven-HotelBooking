# Cách HotelBooking gọi HotelManagement

## Luồng gọi

Frontend chỉ gọi `/hotel` của CAP. CAP đọc URL và khóa dịch vụ từ môi trường, thêm `Authorization: Bearer ...`, rồi gọi `/api/integrations/hotel-booking` của HotelManagement. Không gọi API nhân viên, không cấp khóa dịch vụ cho trình duyệt.

Các API được ánh xạ:

- `GET /hotel/Rooms` → `GET /rooms`.
- `availableRooms(checkIn, checkOut, guests)` → `GET /rooms/available` với cùng tên query.
- `createBooking` → `POST /bookings`, header `Idempotency-Key` bằng `requestId`.
- `lookupBooking` → kiểm tra mã/khóa tại CAP → `GET /bookings/:bookingId`.
- `cancelBooking` → kiểm tra mã/khóa tại CAP → `POST /bookings/:bookingId/cancel`.

`srv/integrations/hotel-management.js` phụ trách HTTP, xác thực, timeout và chuyển lỗi. `srv/hotel-service.js` phụ trách kiểm tra dữ liệu, chuyển định dạng và quyền tra cứu. `srv/hotel-service.cds` không công khai bảng yêu cầu nội bộ.

## Định dạng phòng

ID phòng phía CAP giờ là chuỗi MongoDB ObjectId 24 ký tự từ API, không dùng UUID sáu phòng mẫu. `roomType.name` thành `type`, `nightlyRate` thành `price`, mảng tiện nghi thành chuỗi hiển thị. `imageUrl` là ảnh HTTPS theo loại phòng từ HotelManagement, có mặt trong danh mục và kết quả tìm phòng. Nếu thiếu ảnh hoặc ảnh không tải được, Haven vẫn hiển thị thông tin phòng. Giao diện lấy bộ lọc từ loại phòng thật thay vì cố định Standard/Deluxe/Family/Suite.

Không đọc phòng, kiểm tra trùng lịch hoặc tính tổng tiền chính thức bằng bảng SQLite cũ. Phòng bảo trì/có khách hiện tại có được bán cho tương lai hay không do HotelManagement quyết định; website không tự diễn giải trạng thái vận hành.

## SQLite còn lưu gì?

Bảng mới `OnlineRequests` giữ:

- `ID`: UUID của lần đặt; cũng là idempotency key gửi tới HotelManagement.
- `tokenHash`: SHA-256 của khóa tra cứu ngẫu nhiên 24 byte; không lưu khóa gốc.
- `payload`: dữ liệu chuẩn hóa gửi đi, để khôi phục đúng yêu cầu sau mất mạng.
- `reference`: ban đầu là mã khôi phục `HB-` + UUID bỏ dấu gạch; sau xác nhận đổi thành mã booking của HotelManagement.
- `externalBookingId`: ObjectId booking chính thức.
- `outcome`, `failureStatus`: phân biệt đang chờ, đã nhận booking và bị từ chối dứt khoát. Đây là trạng thái yêu cầu tích hợp, không phải trạng thái lưu trú.

Không lưu trạng thái lưu trú/giá như nguồn chính thức. Mỗi lần tra cứu đọc booking hiện tại từ HotelManagement. Các bảng Rooms/Bookings cũ được giữ nguyên để không mất lịch sử; bản tích hợp không dùng chúng làm nguồn phòng hoặc booking. Booking cục bộ cũ chưa được chuyển sang HotelManagement và không được tra cứu qua luồng mới; cần kế hoạch nhập riêng nếu có dữ liệu thật.

`scripts/integration-storage.js` chỉ tạo/nâng cấp bảng OnlineRequests theo cách bổ sung cột. `npm start` gọi bước này, không deploy/seed các bảng cũ.

## Đặt phòng và khôi phục

1. Trình duyệt tạo UUID yêu cầu và khóa bí mật bằng Web Crypto, lưu nguyên payload trong localStorage trước khi gửi. Nếu không lưu được thì không gửi yêu cầu đặt.
2. CAP chuẩn hóa dữ liệu, kiểm tra requestId/khóa và lưu yêu cầu + hash khóa trong một transaction SQLite riêng. Transaction được commit trước HTTP; không giữ khóa SQLite khi chờ HotelManagement.
3. CAP gửi payload sang HotelManagement với idempotency key đã lưu. Không gửi accessToken của khách tới HotelManagement.
4. HotelManagement tính giá, kiểm tra lịch/sức chứa và trả mã booking. CAP lưu liên kết rồi GET booking để lấy trạng thái hiện tại, kể cả khi POST là kết quả replay cũ.
5. Giao diện nhận mã booking chính thức và khóa, cho lưu file; xóa yêu cầu tạm khi thành công.

Nếu phản hồi bị mất sau khi khách sạn đã tạo booking, yêu cầu ở SQLite vẫn tồn tại. Nút kiểm tra lại hoặc tra cứu bằng mã khôi phục + khóa sẽ gửi lại chính payload với cùng idempotency key. Mã khôi phục vẫn dùng được sau khi mã chính thức đã được lưu.

Lỗi mạng, timeout, 5xx hoặc chưa đọc được trạng thái sau tạo không được coi là đặt thất bại. Không đổi key, không sửa payload trong lần retry. `429` cũng giữ yêu cầu để chờ thử lại. Nếu HotelManagement đã từ chối POST bằng 400/404/409, CAP ghi nhận từ chối; tra cứu sau đó không được âm thầm tạo booking mới.

## Tra cứu, hủy và dữ liệu cá nhân

CAP so hash khóa bằng so sánh thời gian cố định trước khi gọi API chi tiết/hủy. Có bookingId không đồng nghĩa sở hữu booking. Không có endpoint công khai liệt kê yêu cầu hoặc tokenHash.

Receipt hiển thị họ tên, điện thoại và email (nếu có) từ payload đặt phòng đã xác thực. CAP lấy ngày, phòng và trạng thái hiện tại từ HotelManagement; không dùng email/điện thoại từ hồ sơ Guest upstream. HotelManagement đã bổ sung nhánh khách online riêng, thông tin liên hệ chụp lúc đặt và cách bảo vệ email của booking cũ; không được coi trùng điện thoại là bằng chứng sở hữu hồ sơ. Khi kiểm tra một bản triển khai, đối chiếu code và test thực tế để xác định bản sửa đã được đưa lên hay chưa. Lọc dữ liệu tại CAP không thay thế việc bảo vệ nguồn dữ liệu và nơi gửi email ở HotelManagement.

Website hiển thị quyền hủy từ `canCancel`, mã lý do được dịch sang tiếng Việt. HotelManagement vẫn kiểm tra lại tại lúc POST hủy. Khi lỗi mạng lúc hủy, tra cứu lại để biết trạng thái mới nhất; gửi lại yêu cầu hủy booking đã hủy là an toàn.

## Cấu hình và dữ liệu phòng

`HOTEL_MANAGEMENT_URL` là URL gốc, không bao gồm `/api/integrations/hotel-booking`. `HOTEL_BOOKING_API_KEY` phải trùng phía HotelManagement. `HOTEL_MANAGEMENT_TIMEOUT_MS` mặc định 10000. `npm start` đọc `.env`; biến môi trường đã được đặt có ưu tiên cao hơn. Khi triển khai ngoài localhost cần HTTPS và giữ file SQLite trên ổ lưu bền vững.

Phòng phải được quản lý bật `isBookableOnline: true` bằng API quản trị HotelManagement. Danh sách rỗng không dẫn đến fallback dữ liệu mẫu. Khóa thiếu/sai hoặc API hỏng sẽ báo lỗi, không xác nhận booking cục bộ.

## Tra cứu bằng số điện thoại trong phiên trình duyệt

Haven dùng số điện thoại để tìm các mã tra cứu đã lưu trong phiên của tab đặt phòng. Sau đó website vẫn gửi Booking reference và Access key lên CAP để đọc thông tin mới nhất. Khi không còn phiên đó, khách dùng mã và khóa đã lưu. Luồng đặt online chưa gửi email xác nhận.

## Đánh giá theo từng phòng

HotelManagement tổng hợp điểm sao công khai theo ID từng phòng. Haven hiển thị điểm trên thẻ phòng và gọi CAP `roomReviews(roomId, offset)` khi mở chi tiết. CAP chuyển tiếp tới `GET /rooms/:roomId/reviews` của API tích hợp. Chi tiết chỉ hiển thị các bình luận có nội dung và số bình luận. Một lượt chỉ chấm sao vẫn được tính vào điểm trung bình của phòng đó.