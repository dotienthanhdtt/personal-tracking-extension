# Codebase Summary (Navigation Map)

Tài liệu này chỉ dẫn **WHERE** — nơi tìm các điểm vào và chủ sở hữu thực thi của từng miền trong repo. Không mô tả lại chi tiết cài đặt bên trong từng hàm.

## Điểm vào (Entry Points)

- **Ứng dụng Web & New Tab UI:** [`index.html`](../index.html) → [`src/main.tsx`](../src/main.tsx) (áp theme/accent trước first-paint, nạp sample data lần đầu) → [`src/app.tsx`](../src/app.tsx) (khung Bento Grid toàn màn hình).
- **Design Tokens & Base CSS:** [`src/index.css`](../src/index.css) (khai báo `@theme`, `@property`, biến `.dark`, rule con trỏ `pointer` và scrollbar).
- **Chromium / Edge Extension (Manifest V3):** [`public/manifest.json`](../public/manifest.json) (ghi đè `chrome_url_overrides.newtab` và quyền truy cập) + [`public/background.js`](../public/background.js) (service worker mở tab và lắng nghe `chrome.alarms` cho Pomodoro).
- **macOS Local Helper (Multi-Profile Sync + Focus Mode):** [`scripts/mac-focus-helper.mjs`](../scripts/mac-focus-helper.mjs) (HTTP + SSE bridge trên `127.0.0.1:47831`), [`scripts/local-sync-store.mjs`](../scripts/local-sync-store.mjs) (kho đồng bộ nguyên tử `~/.personal-tracker/state.json` + bản sao lưu an toàn `~/.personal-tracker/backups/`), [`scripts/run-local-helper.sh`](../scripts/run-local-helper.sh) (bộ dò binary Node bền vững qua các lần nâng cấp `nvm` & khởi động lại máy), [`scripts/install-focus-helper.mjs`](../scripts/install-focus-helper.mjs) (cài/gỡ LaunchAgent `RunAtLoad` + `KeepAlive`), và [`public/shortcuts/Focus.shortcut`](../public/shortcuts/Focus.shortcut).
- **Lệnh build & đóng gói:** mục `scripts` trong [`package.json`](../package.json).

## Ranh giới Module (`src/`)

| Nhóm đường dẫn | Trách nhiệm & Chủ sở hữu thực thi |
|---|---|
| `src/components/` | Vỏ giao diện dùng chung: khung [`bento-card.tsx`](../src/components/bento-card.tsx), thẻ tiêu đề cột phải [`dashboard-header.tsx`](../src/components/dashboard-header.tsx), hộp thoại cài đặt [`settings-modal.tsx`](../src/components/settings-modal.tsx), cảnh báo đầy bộ nhớ [`storage-alert.tsx`](../src/components/storage-alert.tsx), và các primitive Radix UI trong `src/components/ui/`. |
| `src/features/todo/` | Quản lý công việc 6 cột Kanban & Lịch (`todo-card.tsx`, `kanban-board.tsx`, `calendar-view.tsx`), thẻ task có viền động 1 phút khi mới tạo/cập nhật & nút xoá nhanh khi hover (`task-card.tsx`), state + tự thăng cấp hạn chót + ẩn task `Done` > 30 ngày (`use-todos.ts`), hệ thống Tag màu ngẫu nhiên & bộ lọc (`use-tags.ts`, `tag-picker.tsx`, `tag-filter.tsx`), checklist và modal tạo/chi tiết (`task-dialog.tsx`, `task-detail-dialog.tsx`). |
| `src/features/ai/` | Trợ lý nổi kéo-thả toàn màn hình bật/tắt bằng `Cmd/Ctrl + I` (`floating-ai-assistant.tsx`, `use-floating-position.ts`, `ai-message-list.tsx`, `ai-config-panel.tsx`, `use-ai-chat.ts`), kho Vector cục bộ `IndexedDB` + đồng bộ delta OpenRouter Embeddings (`vector-store.ts`, `openrouter-embeddings.ts`), bộ xếp hạng Hybrid RRF kết hợp Cosine Similarity + từ khoá tiếng Việt bỏ dấu (`ai-context-query.ts`, `vi-text-score.ts`), client gọi OpenRouter ép JSON (`openrouter-client.ts`, `ai-response-parser.ts`) và bộ thực thi `create`/`update` cấm `delete` (`ai-task-executor.ts`). |
| `src/features/bookmarks/` | Lưới Speed-Dial (`bookmark-card.tsx`, `site-tile.tsx`), đọc & khử trùng trang gần đây từ trình duyệt (`use-recent-sites.ts`), gợi ý tự điền URL + tiêu đề (`url-suggestions.ts`, `bookmark-dialog.tsx`), và quản lý nhóm shortcut (`use-bookmarks.ts`, `group-manager-dialog.tsx`). |
| `src/features/pomodoro/` | Đồng hồ Pomodoro 2 cột (`pomodoro-card.tsx`), bộ đếm theo wall-clock & đồng bộ alarm/Focus (`use-pomodoro.ts`), cùng popover hướng dẫn/kiểm tra kết nối macOS Focus (`mac-focus-popover.tsx`). |
| `src/features/habits/` | Thói quen hằng ngày, tính chuỗi streak và lịch sử 7 ngày (`habit-card.tsx`, `use-habits.ts`). |
| `src/features/notes/` | Ghi chú văn bản thuần tự lưu có debounce (`notes-card.tsx`). |
| `src/lib/` | Hạ tầng dùng chung không phụ thuộc feature: lưu trữ `localStorage` (`use-local-storage.ts`), đồng bộ thời gian thực đa Profile qua SSE/HTTP (`profile-sync.ts`, `profile-sync-storage.ts`), áp theme & tính tương phản màu (`settings.ts`, `use-settings.ts`), cầu nối macOS Focus (`mac-focus.ts`), bắt phím tắt & IME (`keyboard.ts`), dữ liệu mẫu/xoá dữ liệu (`sample-data.ts`), thông báo & âm báo Web Audio (`notify.ts`), lấy tiêu đề trang (`fetch-title.ts`), xử lý ngày & URL (`date.ts`, `url.ts`). |

## Bản đồ phân quyền khoá `localStorage` (`pt.*`)

Mọi khoá lưu trữ đều dùng tiền tố `pt.` để tránh xung đột trên `localhost`:

| Khoá | Chủ sở hữu đọc/ghi chính | Vai trò |
|---|---|---|
| `pt.settings` | `src/main.tsx`, `src/lib/use-settings.ts` | Tên board, chế độ Sáng/Tối/Hệ thống, màu chủ đạo, ảnh/màu nền (được giữ lại khi bấm *Xoá data*). |
| `pt.welcomed` | `src/main.tsx`, `src/app.tsx` | Đánh dấu đã qua lần mở đầu tiên để không tự seed lại dữ liệu mẫu. |
| `pt.todos` | `src/features/todo/use-todos.ts` | Danh sách task, checklist, `tagIds` và mốc hoàn thành `doneAt`. |
| `pt.todo-tags` | `src/features/todo/use-tags.ts` | Danh mục tag và màu hex được cấp ngẫu nhiên. |
| `pt.todo-view` | `src/features/todo/todo-card.tsx` | Chế độ xem hiện tại của Todo (`board` hoặc `calendar`). |
| `pt.tasks-hidden` | `src/features/todo/todo-card.tsx` | Trạng thái ẩn riêng tư các card task do `Double Shift` bật/tắt. |
| `pt.bookmarks` / `pt.bookmark-groups` | `src/features/bookmarks/use-bookmarks.ts` | Danh sách shortcut đã ghim và tên các nhóm phân loại. |
| `pt.hidden-recent-hosts` | `src/features/bookmarks/use-recent-sites.ts` | Danh sách hostname gần đây người dùng đã chủ động ẩn khỏi lưới Speed-Dial. |
| `pt.note` | `src/features/notes/notes-card.tsx` | Nội dung ghi chú (ghi có debounce `400ms` và tự flush khi đóng/ẩn tab). |
| `pt.habits` | `src/features/habits/use-habits.ts` | Danh sách thói quen và tập ngày đã hoàn thành. |
| `pt.pomodoro-session` | `src/features/pomodoro/use-pomodoro.ts` | Phiên đếm Pomodoro dùng chung giữa mọi tab (`presetId`, `phase`, `running`, mốc đích `endAt`, `pausedSeconds`). |
| `pt.mac-focus` | `src/features/pomodoro/use-pomodoro.ts` | Cờ bật/tắt đồng bộ macOS Focus và tên Apple Shortcut đích. |
| `pt.ai-config` | `src/features/ai/use-ai-chat.ts` | Cấu hình cục bộ OpenRouter (`apiKey`, `model`, `embeddingModel`) cho Task AI (được giữ lại khi bấm *Xoá data*). |
| `pt.ai-position` | `src/features/ai/use-floating-position.ts` | Vị trí kéo-thả trên màn hình (`xRatio`, `yRatio`) của nút & hộp chat Floating AI, tự đồng bộ giữa các tab và giữ lại khi reload. |

Danh sách khoá nội dung bị xoá/ghi đè khi chạy *Xoá data* hoặc *Tạo data mẫu* được quản lý tập trung tại `DATA_KEYS` trong [`src/lib/sample-data.ts`](../src/lib/sample-data.ts).
