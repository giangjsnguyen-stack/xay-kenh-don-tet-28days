# HƯỚNG DẪN KẾT NỐI GOOGLE SHEETS LƯU TRỮ LEAD (1 PHÚT)

Tài liệu này hướng dẫn cách tạo Web App trên Google Apps Script để nhận dữ liệu từ Landing Page **28 Ngày Xây Kênh Đón Tết** và lưu tự động vào Google Sheets.

---

## Bước 1: Mở Google Sheets
1. Truy cập [sheets.google.com](https://sheets.google.com) và tạo một trang tính mới.
2. Đặt tên trang tính, ví dụ: `Leads - 28 Ngày Xây Kênh Đón Tết (Kane Huynh)`.

---

## Bước 2: Dán Mã Script
1. Trên thanh menu Google Sheets, bấm vào: **Tiện ích mở rộng** (Extensions) -> **Apps Script**.
2. Một tab mới sẽ mở ra với trình chỉnh sửa mã.
3. Xóa đoạn mã mặc định `function myFunction() {}`, sau đó copy toàn bộ nội dung trong file [Code.gs](Code.gs) dán vào đây.
4. Bấm biểu tượng 💾 **Lưu dự án** (Save project) hoặc nhấn tổ hợp phím `Ctrl + S` / `Cmd + S`.

---

## Bước 3: Triển Khai Dưới Dạng Web App (RẤT QUAN TRỌNG)
1. Ở góc trên bên phải, bấm vào nút màu xanh **Triển khai** (Deploy) -> chọn **Tùy chọn triển khai mới** (New deployment).
2. Bấm vào biểu tượng bánh răng ⚙️ bên cạnh "Chọn loại", chọn **Ứng dụng web** (Web app).
3. Điền các thông số:
   - **Mô tả (Description):** `Lead API V2`
   - **Thực thi dưới dạng (Execute as):** `Tôi (email của bạn)`
   - **Ai có quyền truy cập (Who has access):** Chọn **`Bất kỳ ai`** *(Anyone)* -> **BẮT BUỘC CHỌN MỤC NÀY để khách trên web có thể gửi form**.
4. Bấm nút **Triển khai** (Deploy).
5. Khi Google hiện bảng yêu cầu cấp quyền, bấm:
   - **Ủy quyền truy cập** (Authorize access) -> Chọn tài khoản Google của bạn.
   - Bấm **Nâng cao** (Advanced) -> Chọn **Đi tới [Tên dự án] (không an toàn)**.
   - Bấm **Cho phép** (Allow).
6. Google sẽ cung cấp cho bạn một **URL Ứng dụng web** (Web app URL), có dạng:
   ```
   https://script.google.com/macros/s/AKfycbx.../exec
   ```
7. Bấm nút **Sao chép** (Copy) đường link này.

---

## Bước 4: Gắn URL Vào Landing Page
1. Mở file [app.js](../app.js) trong thư mục dự án.
2. Tìm dòng đầu tiên:
   ```javascript
   const CONFIG = {
     GOOGLE_SCRIPT_URL: 'https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec',
     ...
   };
   ```
3. Thay thế link của bạn vào giữa 2 dấu nháy đơn `'...'`.
4. Lưu file lại. Toàn bộ form đăng ký trên Landing Page giờ đây sẽ tự động lưu lead vào Google Sheet ngay lập tức!

---

## HƯỚNG DẪN BẬT / TẮT CHẾ ĐỘ TEST MODE

Landing page cung cấp 3 cách thuận tiện để bạn bật hoặc tắt chế độ Test:

### Cách 1: Bật / Tắt Trực Tiếp Trong Code (app.js)
Mở file `app.js`, tìm dòng đầu tiên:
```javascript
const APP_CONFIG = {
  TEST_MODE: true,  // Đổi thành false để chuyển sang chế độ thanh toán thật
  ...
};
```

### Cách 2: Bật / Tắt Bằng Tham Số Trên URL (Không Cần Sửa Code)
Bạn có thể gửi link kiểm thử cho đồng đội hoặc sếp bằng cách thêm tham số vào sau đường link web:
- **Bật Test Mode:** `https://your-domain.com/landing-page-tet-28days/?test_mode=1`
- **Tắt Test Mode (Về chế độ thật):** `https://your-domain.com/landing-page-tet-28days/?test_mode=0`

### Cách 3: Bật / Tắt Bằng Console Trình Duyệt (F12)
Nhấn phím `F12` (hoặc `Cmd + Option + I` trên Mac), chọn tab **Console** và gõ:
- `setTestMode(true)` : Bật chế độ Test
- `setTestMode(false)` : Tắt chế độ Test (về thanh toán thật)
