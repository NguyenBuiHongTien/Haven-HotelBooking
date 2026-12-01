# Định hướng hoàn thiện dự án

Danh sách ưu tiên đề xuất, không phải các việc đã được giao hoặc đã xong. Trước khi bắt đầu mỗi mục, đối chiếu code/test và chốt tiêu chí theo yêu cầu người dùng. Không chuyển toàn bộ roadmap thành một nhiệm vụ tự động.

## 1. Ổn định luồng đặt phòng

Kiểm chứng đầu-cuối tìm–đặt–tra cứu–hủy, mất phản hồi, retry sau reload, booking đã check-in/paid, dữ liệu phòng online và thông báo lỗi. Đạt khi không tạo trùng trong các tình huống retry được kiểm tra và kết quả website khớp HotelManagement.

## 2. Cải thiện giao diện và khả năng sử dụng

Tách App.jsx khi nhu cầu thật xuất hiện; cải thiện form, mobile, bàn phím, trạng thái pending và khả năng lưu/khôi phục thông tin. Bổ sung kiểm thử trình duyệt cho luồng trọng yếu khi đã chọn công cụ phù hợp; không thêm framework test chỉ để tăng số lượng.

## 3. Chuẩn bị vận hành

Thiết kế lưu bền vững/backup SQLite, migration, log có che dữ liệu, rate limit ở CAP và cách kết hợp giới hạn upstream. Kiểm tra cấu hình môi trường và health checks. Đạt khi mất/restart một tiến trình không làm mất liên kết/khả năng phục hồi booking trong kịch bản đã kiểm tra.

## 4. Hoàn thiện triển khai

Xác định môi trường đích, HTTPS, cách cấp/đổi secret, build và kiểm tra tự động, rollback và dữ liệu thử riêng. Không đưa đường dẫn máy cá nhân, khóa hoặc database vào artifact. Chỉ deploy khi nhiệm vụ có yêu cầu và quyền phù hợp.

## 5. Tính năng sản phẩm tiếp theo

Tài khoản khách/lịch sử đặt phòng, email xác nhận, nội dung phòng/hình ảnh, thanh toán online hoặc nhiều phòng là các lựa chọn cần yêu cầu riêng. Trước khi triển khai, xác định quyền sở hữu dữ liệu, phạm vi HotelManagement, thông báo và chống xử lý lặp; không tự thêm chỉ vì có trong danh sách này.
