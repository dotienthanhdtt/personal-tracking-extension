# Deployment & Operational Guide

Dự án không có máy chủ backend hay biến môi trường bí mật (`.env`). Việc phân phối và vận hành gồm 3 đích: **Static Web App**, **Microsoft Edge / Chrome Extension (Manifest V3)** và **macOS Focus Mode LaunchAgent**.

## 1. Phân phối Static Web App

- **Nguồn lệnh:** `npm run build` trong [`package.json`](../package.json) xuất gói tĩnh hoàn chỉnh vào thư mục `dist/`.
- **Triển khai:** Có thể phục vụ `dist/` từ bất kỳ static host nào hoặc xem thử cục bộ qua `npm run preview`. Ở chế độ Web thuần, các tính năng phụ thuộc `chrome.*` tự động ẩn gọn mà không cần cấu hình riêng.

## 2. Đóng gói & Cài đặt Microsoft Edge / Chrome Extension

- **Nguồn lệnh & Manifest:** `npm run build:ext` / `npm run zip:ext` trong [`package.json`](../package.json); cấu hình extension tại [`public/manifest.json`](../public/manifest.json) và service worker tại [`public/background.js`](../public/background.js).
- **Cài đặt trên máy cá nhân (Unpacked):**
  1. Chạy `npm run zip:ext` để cập nhật thư mục `dist/` (và gói `personal-tracker-edge-extension.zip` nếu cần mang sang máy khác giải nén).
  2. Mở `edge://extensions` (hoặc `chrome://extensions`), bật **Developer mode (Chế độ nhà phát triển)**.
  3. Chọn **Load unpacked (Tải tiện ích đã giải nén)** và trỏ vào thư mục `dist/` của repo.
  4. Mở tab mới; nếu trình duyệt hỏi xác nhận giữ tiện ích thay đổi trang Tab mới, chọn **Keep changes (Giữ thay đổi)**.

## 3. Tích hợp Local Helper (Đồng bộ đa Profile & macOS Focus Mode)

Local Helper chạy ngầm trên cổng `127.0.0.1:47831` đảm nhiệm đồng thời 2 việc:
- **Đồng bộ thời gian thực đa Profile:** Gom dữ liệu `pt.*` của mọi profile Chrome / Edge / Brave (và `localhost`) về `~/.personal-tracker/state.json` kèm kênh đẩy tức thì SSE (`/sync/events`). Các khoá nội bộ `pt._*` giữ riêng cho từng profile; profile mới mở lần đầu chưa bấm *Bắt đầu* sẽ không ghi đè dữ liệu mẫu lên dữ liệu thật, và profile cũ đã có dữ liệu riêng được tự động sao lưu vào `~/.personal-tracker/backups/` trước lần hợp nhất đầu tiên.
- **Tự bật lại sau khi tắt máy / khởi động lại macOS:** Cài dưới dạng `LaunchAgent` (`~/Library/LaunchAgents/com.personal-tracker.mac-focus.plist`) với `RunAtLoad: true`, `KeepAlive: true`, `launchctl enable` và trình bao [`scripts/run-local-helper.sh`](../scripts/run-local-helper.sh) tự dò lại binary `node` kể cả khi người dùng nâng cấp phiên bản Node trong `nvm`.

Cài đặt (chỉ cần chạy 1 lần trên máy Mac):

1. **Background LaunchAgent Helper (Bắt buộc cho Đồng bộ đa Profile & Focus Mode):**
   - Cài đặt và kích hoạt tự khởi chạy cùng macOS bằng `npm run focus:install` (hoặc `npm run helper:install`, sở hữu bởi [`scripts/install-focus-helper.mjs`](../scripts/install-focus-helper.mjs)).
   - Gỡ bỏ hoàn toàn khi không dùng nữa bằng `npm run focus:uninstall`.
2. **Apple Shortcut tên `focus` (Tuỳ chọn, dành cho tự bật/tắt macOS Focus Mode):**
   - Trong ứng dụng **Shortcuts** của macOS cần có một Shortcut tên `focus` (không phân biệt hoa thường) chứa hành động `Turn Do Not Disturb On/Off` ở chế độ **Toggle**.
   - Có thể tải nhanh file mẫu đã ký sẵn tại [`public/shortcuts/Focus.shortcut`](../public/shortcuts/Focus.shortcut) (hoặc bấm nút tải ngay trong popover biểu tượng Mặt trăng trên thẻ Pomodoro) rồi mở để thêm vào Shortcuts.

---

## Bảng tra cứu vận hành (Operational Lookup Routes)

### Route 1: Kiểm tra & chẩn đoán macOS Focus Helper (`com.personal-tracker.mac-focus`)

| Trường | Nội dung |
|---|---|
| **When to use** | Khi bấm *Bắt đầu* Pomodoro trên macOS nhưng Focus Mode không tự bật/tắt, hoặc popover Mặt trăng trên thẻ Pomodoro báo chưa kết nối được Local Helper. |
| **Scope** | Phiên đăng nhập người dùng hiện tại trên máy macOS cục bộ (`gui/$(id -u)`), cổng loopback `127.0.0.1:47831` (hoặc biến `MAC_FOCUS_PORT` nếu ghi đè). |
| **Source of truth** | [`scripts/install-focus-helper.mjs`](../scripts/install-focus-helper.mjs), [`scripts/mac-focus-helper.mjs`](../scripts/mac-focus-helper.mjs), file cấu hình `~/Library/LaunchAgents/com.personal-tracker.mac-focus.plist` và danh sách `/usr/bin/shortcuts list`. |
| **How to look up** | 1. Kiểm tra trạng thái HTTP helper: `curl -fsS http://127.0.0.1:47831/health`<br>2. Kiểm tra tiến trình LaunchAgent: `launchctl print gui/$(id -u)/com.personal-tracker.mac-focus`<br>3. Kiểm tra Apple Shortcut hiện có: `/usr/bin/shortcuts list \| grep -i '^focus$'`<br>4. Đọc 50 dòng log gần nhất: `tail -n 50 ~/Library/Logs/com.personal-tracker.mac-focus.log` |
| **Access and permission** | Quyền tài khoản người dùng cục bộ trên macOS (không cần `sudo`). Lần đầu `/usr/bin/shortcuts` điều khiển Focus Mode, macOS có thể yêu cầu cấp quyền tự động hoá cho Node/Shortcuts trong *System Settings → Privacy & Security*. Không có secret hay token. |
| **Limits** | Chỉ lắng nghe trên `127.0.0.1` và chỉ chấp nhận `Origin` từ `localhost` / `127.0.0.1` hoặc `chrome-extension://<32-ký-tự>`; đọc log giới hạn bằng `tail -n` để không treo phiên. Việc đọc `/health` hay log không tự thay đổi trạng thái Focus. |
| **Verification and fallback** | `/health` trả về HTTP 200 với JSON `{"ok":true,...}` và popover Mặt trăng trên thẻ Pomodoro chuyển sang trạng thái đã kết nối. Nếu Node binary đã đổi đường dẫn (ví dụ sau khi nâng cấp version trong `nvm`), chạy lại `npm run focus:install` để cập nhật `ProgramArguments` trong plist rồi kiểm tra lại `/health`. |

### Route 2: Làm mới & kiểm tra Microsoft Edge / Chrome MV3 Extension

| Trường | Nội dung |
|---|---|
| **When to use** | Sau khi sửa mã nguồn mà tab mới trên Edge/Chrome chưa phản ánh giao diện mới, không đọc được trang *Gần đây*, hoặc Pomodoro đóng tab không tự tắt Focus khi hết giờ. |
| **Scope** | Profile trình duyệt Microsoft Edge hoặc Google Chrome cụ thể nơi đã nạp unpacked extension từ thư mục `dist/`. |
| **Source of truth** | Bản build trong `dist/` (sinh từ [`package.json`](../package.json) `npm run zip:ext`), [`public/manifest.json`](../public/manifest.json), và trang quản lý tiện ích của trình duyệt (`edge://extensions` hoặc `chrome://extensions`). |
| **How to look up** | 1. Chạy `npm run zip:ext` để đồng bộ `dist/` với mã nguồn mới nhất.<br>2. Mở `edge://extensions` (hoặc `chrome://extensions`), tìm thẻ **Personal Tracker**.<br>3. Nếu `public/manifest.json` hoặc `public/background.js` vừa thay đổi, bấm nút **Reload (Tải lại)** trên thẻ tiện ích và mở link **Service worker** để xem console/log của worker nền. |
| **Access and permission** | Quyền thao tác trực tiếp trên profile trình duyệt cục bộ; các quyền runtime được khai báo tường minh tại `permissions` trong [`public/manifest.json`](../public/manifest.json) (`notifications`, `alarms`, `history`, `topSites`). |
| **Limits** | Dữ liệu `localStorage` của extension gắn riêng với `chrome-extension://<extension-id>` của từng profile trình duyệt — tách biệt hoàn toàn với dữ liệu trên `http://localhost:5173`. Xoá tiện ích khỏi trình duyệt sẽ xoá luôn vùng `localStorage` của extension đó. |
| **Verification and fallback** | Mở tab mới thấy giao diện mới nhất, mục Bookmark hiển thị bộ lọc *Gần đây* (chứng tỏ quyền `history`/`topSites` hoạt động), và Service Worker ở trạng thái *Active* không báo lỗi đỏ trong `edge://extensions`. |
