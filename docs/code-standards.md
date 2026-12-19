# Code Standards

## Nguyên tắc cốt lõi

- **KISS · DRY · YAGNI:** Chỉ viết đúng phần giải quyết nhu cầu thực tế trên dashboard; tái sử dụng primitive có sẵn trong `src/components/` và `src/lib/` thay vì tạo tầng trừu tượng dự phòng.
- **Đặt tên file `kebab-case` tự mô tả:** Tên file phản ánh trực tiếp vai trò để người đọc và công cụ tìm kiếm nhận diện ngay mà không cần mở nội dung (ví dụ: `mac-focus-popover.tsx`, `use-recent-sites.ts`, `url-suggestions.ts`).
- **Ngân sách kích thước file (~200 dòng):** Giữ mỗi file gọn trong khoảng 200 dòng bằng cách tách rõ hook dữ liệu (`use-*.ts`), kiểu/hằng miền (`*-types.ts`), và component trình bày (`*-card.tsx`, `*-dialog.tsx`).

## Quy tắc an toàn dữ liệu & Tương tác

### 1. Tương thích ngược với `localStorage`
- Mọi thay đổi cấu trúc dữ liệu lưu trong `pt.*` **phải tự chuẩn hoá dữ liệu cũ khi đọc**, không làm mất dữ liệu đang có trên trình duyệt của người dùng (tham khảo cách `migrateLegacyStatus` trong [`src/features/todo/use-todos.ts`](../src/features/todo/use-todos.ts) chuyển các task mang `status: "todo"` cũ sang `today` / `this_week` / `this_month` theo `dueDate`).
- Mọi thao tác xoá toàn bộ hoặc nạp lại dữ liệu mẫu phải gọi `suspendPersistence()` từ [`src/lib/use-local-storage.ts`](../src/lib/use-local-storage.ts) trước khi xoá khoá và reload trang để ngăn các state có debounce ghi đè ngược lúc `pagehide`.
- Không xoá cứng các task `Done` theo thời gian; chỉ lọc hiển thị qua `isArchivedDone`.

### 2. Nhập liệu tiếng Việt (IME) & Phím tắt toàn cục
- Khi bắt phím `Enter` để gửi form hoặc thêm mục nhanh (checklist, tag, shortcut), luôn dùng helper `isSubmitEnter` trong [`src/lib/keyboard.ts`](../src/lib/keyboard.ts) để bỏ qua sự kiện `Enter` đang chốt dấu tiếng Việt (`isComposing`).
- Phím tắt toàn cục không dùng modifier chuẩn (như `useDoubleShift`) bắt buộc phải huỷ chuỗi nhấn ngay khi có phím khác xen vào, có tổ hợp `Meta`/`Ctrl`/`Alt`, hoặc giữ phím quá ngưỡng thời gian nhằm không kích hoạt nhầm lúc người dùng gõ chữ hoa trong ô Ghi chú hay hộp thoại.

### 3. Suy giảm êm (Graceful Degradation) ở ranh giới trình duyệt & OS
- Mã UI trong `src/` không được giả định `chrome.runtime`, `chrome.history`, `chrome.topSites`, `chrome.alarms`, `Notification` hay Local Helper `http://127.0.0.1:47831` luôn tồn tại. Luôn kiểm tra tính khả dụng ở runtime và bắt lỗi mạng im lặng như trong [`src/lib/mac-focus.ts`](../src/lib/mac-focus.ts) và [`src/features/bookmarks/use-recent-sites.ts`](../src/features/bookmarks/use-recent-sites.ts).

### 4. Quản lý phụ thuộc
- Chỉ `import` package đã có mặt trong `dependencies` của [`package.json`](../package.json). Mọi thư viện mới phải cài qua `npm install` và kiểm chứng qua bản build TypeScript đầy đủ.

## Kiểm chứng & Chính sách Kiểm thử

### Cổng kiểm chứng bắt buộc sau mỗi thay đổi
Vì dự án phát hành đồng thời cho Web và unpacked Microsoft Edge Extension từ thư mục `dist/`, sau mỗi thay đổi logic hoặc giao diện trong `src/` hoặc `public/`, chạy lệnh sở hữu tại [`package.json`](../package.json):

```bash
npm run zip:ext
```

Lệnh này thực thi tuần tự `tsc -b` (kiểm tra kiểu nghiêm ngặt toàn dự án), `vite build` (cập nhật thư mục unpacked `dist/`) và đóng gói lại `personal-tracker-edge-extension.zip`.

### Nguyên tắc khi bổ sung kiểm thử tự động
Dự án hiện kiểm chứng bằng `tsc -b` + bản build thực tế mà chưa gắn test runner. Khi bổ sung bộ test tự động trong tương lai:
- **Chỉ test logic do dự án sở hữu:** Ưu tiên unit test thuần (không cần DOM/browser nặng) cho các quy tắc nghiệp vụ dễ hồi quy: di trú trạng thái & ngưỡng ẩn 30 ngày (`use-todos.ts`), tính chuỗi streak (`use-habits.ts`), khử trùng & gợi ý URL (`url-suggestions.ts`), tính độ chói màu (`settings.ts`), và hàng đợi trạng thái toggle trong `scripts/mac-focus-helper.mjs`.
- **Không test lại đảm bảo của thư viện ngoài:** Không viết test chỉ để kiểm tra Radix UI đóng mở popover hay `dnd-kit` phát sự kiện kéo.
- **Tách biệt môi trường & tiền định:** Cô lập `localStorage` và đồng hồ thời gian (`Date.now`) trong từng ca test, chạy tuần tự mặc định, không dùng `sleep` ngẫu nhiên để chờ debounce/timer.
