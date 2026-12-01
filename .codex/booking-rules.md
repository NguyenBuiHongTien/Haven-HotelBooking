# Quy tắc booking và dữ liệu

Đây là baseline của adapter hiện tại. Khi HotelManagement đổi chính sách, đối chiếu code/API và cập nhật CAP, giao diện, test cùng tài liệu; không tự đổi nghiệp vụ chỉ từ một ví dụ.

## Ngày, số khách và giá

- API tích hợp nhận ngày thực dạng YYYY-MM-DD, ngày nhận không quá khứ theo Asia/Ho_Chi_Minh, kỳ nghỉ 1–30 đêm.
- Ngày trả phải sau ngày nhận; hai kỳ nghỉ trả/nhận cùng ngày không trùng lịch: khoảng ở là [checkIn, checkOut).
- Số khách nguyên 1–10; HotelManagement kiểm tra lại theo sức chứa loại phòng. Không chỉ dựa vào validation trình duyệt.
- Giá tìm kiếm là báo giá, không giữ chỗ. Giá xác nhận/tổng tiền lấy từ HotelManagement, không nhận giá do khách quyết định.
- Khi retry yêu cầu đã gửi, không chặn khôi phục chỉ vì ngày nhận nay đã thành quá khứ; chỉ yêu cầu mới phải vượt kiểm tra ngày tương ứng.

## Thông tin liên hệ và quyền sở hữu

- Họ tên bắt buộc, tối đa 100 ký tự; điện thoại đầu vào tối đa 25 ký tự, chuẩn hóa +84/84 thành 0, rồi kiểm tra /^0\d{9,10}$/.
- Email tối đa 200 ký tự, tùy chọn, nếu nhập phải hợp lệ; note tùy chọn tối đa 500 ký tự.
- Trùng số điện thoại không xác minh danh tính và không cho phép lấy/gộp thông tin từ Guest khác. Không đổ email cũ vào email khách để trống.
- Giữ receipt tối thiểu hiện có, không chuyển tiếp toàn bộ response upstream. Thay đổi hiển thị thông tin cá nhân phải xét quyền tra cứu và nguồn dữ liệu trước.
- Khóa tra cứu do Web Crypto tạo; server lưu hash, so sánh thời gian cố định. Service key là thông tin riêng giữa hai backend, không dùng làm khóa tra cứu.
- localStorage pending chứa dữ liệu khách và khóa: không log/chụp, giữ vòng đời ngắn, xóa theo kết quả chắc chắn, không nhầm đây là nơi lưu secret dịch vụ.

## Trạng thái và hủy

- Booking: pending, confirmed, checked_in, checked_out, cancelled; dịch riêng từng trạng thái trên giao diện.
- Phòng: available, occupied, dirty, cleaning, maintenance; không gán các giá trị này vào trạng thái booking.
- HotelManagement quyết định phòng có thể bán theo khoảng ngày; room status available không tự chứng minh phòng trống.
- Online cancellation hiện chỉ trước ngày nhận, trạng thái pending/confirmed, chưa có hóa đơn paid. canCancel và cancelReasonCode từ API phục vụ hiển thị; POST hủy phải được upstream kiểm tra lại.
- Hủy lặp booking đã hủy phải trả kết quả nhất quán. Nếu phản hồi hủy mất, tra cứu lại thay vì khẳng định thất bại.

## Kết quả không chắc chắn

- Không tạo key mới hoặc sửa payload khi đang pending. Có externalBookingId thì lấy trạng thái hiện tại, không tạo thêm booking.
- Giữ yêu cầu qua timeout, lỗi mạng, 5xx và 429; người dùng có thể kiểm tra lại cùng attempt sau reload.
- Khi POST bị từ chối dứt khoát theo hợp đồng hiện tại, lưu REJECTED để lookup không âm thầm tạo booking về sau. Không tự coi mọi 4xx ở mọi bước đều chứng minh POST chưa thành công.
- Không giữ transaction SQLite mở trong khi chờ HTTP. Không xóa dữ liệu cũ để xử lý lỗi migration.
