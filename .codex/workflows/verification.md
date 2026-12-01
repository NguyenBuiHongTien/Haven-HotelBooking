# Kiểm chứng và chạy dự án

Các lệnh chạy từ gốc HotelBooking bằng PowerShell. Đọc package.json trước nếu scripts đã thay đổi.

## Chọn kiểm tra theo thay đổi

- Chỉ tài liệu/cấu hình: kiểm tra link tương đối, đường dẫn, cú pháp cấu hình và lệnh tồn tại; không cần khởi động dịch vụ hoặc thêm test ứng dụng.
- React/CSS: `npm.cmd run build:hotel`; thử trên trình duyệt khi thay đổi hành vi hoặc bố cục. Build thành công không chứng minh UX đúng.
- CAP/adapter/CDS/validation/recovery: `npm.cmd run test:hotel`; build thêm nếu có thay đổi ảnh hưởng frontend.
- Hợp đồng upstream/transaction/schema tích hợp: chọn thêm `npm.cmd run test:integration` khi có môi trường thử nghiệm phù hợp.

Không chạy lệnh cài dependency hoặc database deploy nếu dependency đã đủ và nhiệm vụ không cần.

## Test tích hợp thật

Prerequisites: mã nguồn và node_modules HotelManagement ở đường dẫn xác định; MongoDB thử nghiệm hỗ trợ transaction/replica set. Không cần chạy UI nhân viên để test script.

```powershell
$env:MONGODB_TEST_URL='mongodb://127.0.0.1:27017/?directConnection=true'
npm.cmd run test:integration
```

Chỉ dùng URL này nếu đó là instance thử nghiệm phù hợp. Có thể đặt `HOTEL_MANAGEMENT_BACKEND_PATH` trỏ backend khi khác đường dẫn mặc định. Script hiện tạo database ngẫu nhiên `hotel_cap_test_...`, dùng SQLite trong bộ nhớ và dọn đúng database thử nghiệm đó. Kiểm tra lại cơ chế cô lập trước khi thay đổi test cleanup.

Docker/MongoDB không chạy là thiếu môi trường, không phải bằng chứng API sai. Báo kiểm tra chưa chạy và lý do; không tự tắt container khác, xóa volume, seed hay tạo database nghiệp vụ để ép test qua.

## Chạy để kiểm tra thủ công

1. Kiểm tra cổng trước khi start để không tạo server trùng. HotelManagement mặc định backend 5000; CAP 4004; Vite 5173. Cổng UI quản trị phụ thuộc cách chạy, không suy ra từ backend.
2. `.env` dựa trên `.env.example`; kiểm tra biến cần thiết mà không in giá trị khóa. `npm start` đọc file; code test không cần dùng khóa thật.
3. `npm.cmd run build:hotel`, rồi `npm.cmd start`. Nếu cần dev UI, mở terminal khác chạy `npm.cmd run dev:hotel`.
4. Kiểm tra `/api/health` HotelManagement và `/hotel/Rooms` CAP. 200 với danh sách rỗng có thể do chưa có phòng/isBookableOnline; không fallback sang sample.
5. Chỉ khi được phép dùng dữ liệu thử: tìm ngày tương lai, đặt, lưu mã/khóa, đối chiếu booking bên quản lý, tra cứu, hủy rồi tìm lại lịch. Check-in/check-out thử trên booking phù hợp riêng.
6. Network trình duyệt hiển thị `/hotel/...`; lời gọi HotelManagement diễn ra ở CAP nên không xuất hiện thành request trực tiếp từ React.

Ghi lại tiến trình/port mình khởi chạy. Dọn tài nguyên thử nghiệm do mình tạo khi xong; giữ server chạy nếu người dùng yêu cầu để họ thao tác. Không dừng tiến trình của người dùng.

## Những trường hợp quan trọng khi sửa booking

- Thiếu/sai khóa tra cứu không được gọi upstream hoặc lộ dữ liệu.
- Gửi đồng thời cùng request không tạo trùng; cùng key khác payload bị chặn.
- Mất phản hồi sau tạo hoặc lỗi GET sau POST vẫn khôi phục được.
- Replay sau khi hủy/check-in trả trạng thái mới; REJECTED không âm thầm đặt lại.
- Sai ngày, quá 30 đêm, điện thoại/email sai, vượt sức chứa và trùng lịch được xử lý đúng lớp.
- Hủy bị chặn khi paid/checked_in/checked_out/quá hạn; hủy lặp nhất quán.

Chọn các trường hợp liên quan tới bản sửa, không bắt chạy toàn bộ mọi lần. Kết luận cần ghi lệnh thực chạy, kết quả và phần chưa kiểm chứng; không dùng số test cũ như bằng chứng.
