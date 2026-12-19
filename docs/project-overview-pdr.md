# Project Overview & Product Requirements

## Mục tiêu sản phẩm (WHY)

**Personal Tracker** giải quyết bài toán phân mảnh công cụ cá nhân hằng ngày (việc cần làm theo tầm nhìn thời gian, trang web hay mở, ghi chú nhanh, đồng hồ tập trung và thói quen) bằng **một màn hình Bento Grid duy nhất** xuất hiện ngay khi mở tab mới trên trình duyệt.

Mỗi hồ sơ trình duyệt là một không gian độc lập hoàn toàn cục bộ: mở lên dùng ngay, không đăng nhập, không độ trễ mạng, không rò rỉ dữ liệu cá nhân ra máy chủ bên ngoài.

## Non-goals (Những gì dự án chủ đích KHÔNG làm)

- **Không backend, không đồng bộ đám mây, không tài khoản:** Toàn bộ trạng thái nằm trong `window.localStorage` của từng profile trình duyệt (`src/lib/use-local-storage.ts`).
- **Không tự động xoá vĩnh viễn dữ liệu người dùng:** Task đã hoàn thành quá hạn lưu trữ chỉ được **tự ẩn** khỏi cột `Done`, tuyệt đối không bị xoá tự động khỏi bộ nhớ (`isArchivedDone` trong `src/features/todo/use-todos.ts`).
- **Không để người dùng phải chọn màu Tag thủ công:** Màu tag được cấp tự động ngẫu nhiên (ưu tiên các màu chưa dùng trong bảng màu) để giữ thao tác tạo tag tức thì và đồng nhất tương phản (`pickRandomTagColor` trong `src/features/todo/use-tags.ts`).
- **Không hiện chỉ báo trạng thái khi ẩn riêng tư (Stealth Privacy):** Khi kích hoạt ẩn task bằng `Double Shift`, giao diện không hiển thị bất kỳ badge hay dòng thông báo `"Đang ẩn task"` nào trên thanh công cụ để tránh gây chú ý khi chia sẻ màn hình (`src/features/todo/todo-card.tsx`).
- **Không bật popup xác nhận của trình duyệt khi chuyển Focus Mode:** Tích hợp macOS Focus phải chạy hoàn toàn im lặng ở nền qua Local Helper thay vì gọi URL scheme `shortcuts://` từ trình duyệt (`src/lib/mac-focus.ts`).
- **Không trình soạn thảo Rich-Text phức tạp cho Ghi chú:** Ghi chú giữ dạng văn bản thuần một vùng duy nhất để gõ tức thì, không phân thư mục (`src/features/notes/notes-card.tsx`).

## Thuật ngữ miền & Quy tắc nghiệp vụ

| Thuật ngữ | Ý nghĩa nghiệp vụ | Nơi thực thi |
|---|---|---|
| **Horizon Columns & Auto-Promotion** | Các cột hoạch định theo tầm nhìn thời gian (`Backlog`, `This Month`, `This Week`, `Today`, `Doing`, `Done`). Task có `dueDate` trong 4 cột hoạch định đầu sẽ **tự động thăng cấp 1 chiều** tiến dần về `Today` theo tháng lịch và tuần lịch Thứ Hai – Chủ Nhật (không bao giờ giật lùi task đã kéo lên làm sớm, và không đụng tới `Doing`/`Done`). | `TASK_STATUSES` tại `src/features/todo/task-types.ts`, `promoteTaskByDueDate` tại `src/features/todo/use-todos.ts` |
| **Archived Done (30-day Auto-hide)** | Task ở cột `Done` có `doneAt` quá 30 ngày tự động ẩn khỏi mặc định để bảng luôn thoáng nhưng vẫn mở xem lại được bất cứ lúc nào qua nút bật/tắt trên tiêu đề cột `Done`. | `DONE_HIDE_DAYS`, `isArchivedDone` tại `src/features/todo/use-todos.ts` |
| **Stealth Task Hide** | Nhấn phím `Shift` đơn lẻ 2 lần liên tiếp nhanh (`<= 360ms`) sẽ ẩn/hiện toàn bộ card task trên cả view `Board` lẫn `Lịch` và tự đóng popup chi tiết đang mở. | `useDoubleShift` tại `src/lib/keyboard.ts`, `TodoCard` tại `src/features/todo/todo-card.tsx` |
| **Speed-Dial Tiles** | Các ô vuông nhỏ kết hợp **Shortcut** do người dùng ghim và trang **Gần đây** đọc trực tiếp từ lịch sử trình duyệt (khử trùng theo hostname, ẩn được từng domain không muốn hiện). | `src/features/bookmarks/bookmark-card.tsx`, `src/features/bookmarks/use-recent-sites.ts` |
| **First-visit Sample Seed** | Lần truy cập đầu tiên (`pt.welcomed === null`) tự nạp bộ dữ liệu mẫu có ngày tương đối theo hôm nay kèm hộp thoại chào mừng; xoá data trong Cài đặt chỉ xoá dữ liệu nội dung, giữ nguyên giao diện cá nhân hoá. | `src/main.tsx`, `src/lib/sample-data.ts` |

## Câu hỏi mở (Chưa cam kết lộ trình)

- **Theo dõi chi tiêu (Expense Card):** Từng được nêu ở dạng ý tưởng chờ trong bản phác thảo đầu tiên (`docs/requirement.md`), hiện chưa có cam kết triển khai để giữ bố cục Bento Grid 1 màn hình tập trung cho năng suất làm việc.
