# System Architecture

## Ranh giới hệ thống

```mermaid
flowchart LR
  subgraph Browser["Trình duyệt (Web Tab hoặc Edge/Chrome MV3 New Tab)"]
    UI["React SPA (src/app.tsx)"]
    LS[("window.localStorage (pt.*)")]
    SW["MV3 Service Worker (public/background.js)"]
    CAPI["Chromium APIs (history, topSites, alarms)"]
  end

  subgraph MacHost["macOS Host (LaunchAgent tự bật cùng máy)"]
    Helper["LaunchAgent HTTP/SSE Helper (127.0.0.1:47831)"]
    Store[("~/.personal-tracker/state.json")]
    SC["/usr/bin/shortcuts run 'focus'"]
  end

  UI <--> LS
  UI -. "GET/POST /sync/* + SSE /sync/events" .-> Helper
  Helper <--> Store
  UI -. "Đọc trang gần đây & gợi ý URL" .-> CAPI
  UI -. "SYNC_POMODORO_ALARM" .-> SW
  SW <--> CAPI
  UI -. "POST /focus (keepalive)" .-> Helper
  SW -. "POST /focus (state: off khi mọi tab đã đóng)" .-> Helper
  Helper --> SC
```

## Bất biến và Điểm biến thiên (Invariants & Variation Points)

Cùng một bản build từ Vite (`dist/`) vận hành trên **ba cấu hình môi trường thực tế**: (1) Web SPA thuần trên trình duyệt bất kỳ, (2) Chromium/Edge New Tab Extension (Manifest V3), và (3) macOS có cài thêm Local Focus Helper.

- **Bất biến trên mọi môi trường:**
  - Giao diện Bento Grid, toàn bộ luồng Todo/Tag/Ghi chú/Thói quen/Cài đặt và dữ liệu `localStorage` hoạt động đầy đủ mà không cần mạng, không cần quyền extension và không cần helper trên máy.
  - Không bao giờ ném lỗi hay hiện hộp thoại xin quyền hệ điều hành ngoài ý muốn nếu phần mở rộng (extension API hoặc local helper) vắng mặt.
- **Ranh giới biến thiên (Seam) & Lý do đặt ranh giới:**
  - **Cầu nối lịch sử trình duyệt (`chrome.history` / `chrome.topSites`):** Chỉ khả dụng khi chạy trong ngữ cảnh MV3 Extension. Ranh giới nằm ở [`src/features/bookmarks/use-recent-sites.ts`](../src/features/bookmarks/use-recent-sites.ts) và [`src/features/bookmarks/url-suggestions.ts`](../src/features/bookmarks/url-suggestions.ts) thông qua kiểm tra tồn tại runtime (`globalThis.chrome`). Ở bản Web thuần, Bookmark tự thu gọn về chế độ Shortcut thủ công + danh mục trang phổ biến tĩnh.
  - **Cầu nối đánh thức Pomodoro (`chrome.alarms`):** Trình duyệt hiện đại (đặc biệt tính năng *Sleeping Tabs* của Edge) có thể đóng băng `setInterval` ở tab nền. Ranh giới đồng bộ nằm ở `syncExtensionFocusAlarm` trong [`src/lib/mac-focus.ts`](../src/lib/mac-focus.ts) và [`public/background.js`](../public/background.js) để đảm bảo đúng giây kết thúc phiên Focus vẫn đánh thức được tab hoặc tự tắt Focus Mode kể cả khi mọi tab tracker đã đóng.
  - **Cầu nối macOS Focus (`http://127.0.0.1:47831`):** Ranh giới tách ở giao thức HTTP loopback trong [`src/lib/mac-focus.ts`](../src/lib/mac-focus.ts) và [`scripts/mac-focus-helper.mjs`](../scripts/mac-focus-helper.mjs). Nếu helper chưa cài hoặc chạy trên Windows/Linux, lệnh gọi thất bại im lặng (silent no-op), đồng hồ Pomodoro vẫn đếm, đổ chuông và bắn thông báo bình thường.

## Sổ quyết định kiến trúc (Decision Ledger)

| Quyết định | Phương án đã loại bỏ | Đánh đổi chấp nhận & Nơi sở hữu |
|---|---|---|
| **Dùng LaunchAgent HTTP loopback (`127.0.0.1:47831`) để gọi `/usr/bin/shortcuts`** | Gọi URL scheme `shortcuts://run-shortcut` trực tiếp từ trình duyệt; hoặc dùng Chrome Native Messaging. | `shortcuts://` luôn bật popup xác nhận của trình duyệt và kéo cửa sổ `Shortcuts.app` lên tiền cảnh gây mất tập trung; Native Messaging buộc khoá cứng vào một Extension ID cố định. HTTP loopback cần cài 1 lệnh `npm run focus:install` nhưng chạy ngầm tuyệt đối cho cả localhost lẫn unpacked extension, kiểm soát bảo mật bằng whitelist `Origin` + `Access-Control-Allow-Private-Network: true` (`scripts/mac-focus-helper.mjs`). |
| **Một Apple Shortcut dạng Toggle duy nhất (`focus`) kèm hàng đợi trạng thái ở Helper** | Bắt người dùng cài 2 Shortcut riêng (`Focus On` và `Focus Off`). | Giảm một nửa thao tác cài đặt cho người dùng. Để tránh lệch pha khi Shortcut bên dưới là lệnh *Toggle*, `scripts/mac-focus-helper.mjs` tuần tự hoá mọi request qua Promise queue và giữ biến `currentActive` phía server để bỏ qua lệnh trùng trạng thái (`state: "on"` khi đã bật, hoặc `"off"` khi đã tắt). |
| **Đếm Pomodoro theo mốc thời gian thực (`endAt` wall-clock) & đồng bộ đa tab qua `storage` + `navigator.locks`** | Giữ state đếm trong `useState` riêng từng tab hoặc ghi `secondsLeft` vào `localStorage` mỗi giây. | Mở nhiều New Tab hoặc đóng tab cũ mở tab mới đều nhìn thấy cùng một bộ đếm theo `endAt - Date.now()` mà chỉ ghi `localStorage` khi chuyển trạng thái (Start/Pause/Reset/Skip/Rollover). Khi hết giờ Focus, `navigator.locks` đảm bảo chỉ một tab phát chuông và tắt ngay macOS Focus/Do Not Disturb, sau đó đợi 30 giây (`POST_DND_NOTIFY_DELAY_MS` qua MV3 `chrome.alarms` / `setTimeout`) mới bắn thông báo trình duyệt để macOS Notification Center không nuốt banner; nếu mọi tab đã đóng thì `background.js` và bộ hẹn `endAt` trên Local Helper vẫn tự tắt Mac Focus và gửi thông báo sau 30 giây (`src/features/pomodoro/use-pomodoro.ts`, `public/background.js`). |
| **Cờ `suspendPersistence()` trước khi Xoá data / Tạo data mẫu + reload** | Chỉ gọi `localStorage.removeItem(...)` rồi `location.reload()`. | Các trường dùng debounce như Ghi chú đăng ký `pagehide` listener để flush dữ liệu trong RAM xuống `localStorage` lúc đóng/reload trang — nếu không khoá ghi trước khi reload, nội dung cũ sẽ tự ghi đè trở lại sau khi vừa xoá (`src/lib/use-local-storage.ts`, `src/lib/sample-data.ts`). |
| **Áp `applySettings` đồng bộ trong `main.tsx` trước `createRoot` và bật `.theme-ready` ở frame kế tiếp** | Áp theme trong `useEffect` của React và bật CSS transition cho `--color-accent` ngay từ đầu. | Chặn hoàn toàn hiện tượng nháy sáng/tối (FOUC) và tránh hiệu ứng màu chủ đạo quét từ màu mặc định sang màu đã lưu ở lần vẽ đầu tiên, trong khi vẫn giữ hiệu ứng cross-fade mượt khi người dùng kéo chọn màu trực tiếp trong Cài đặt (`src/main.tsx`, `src/index.css`). |
| **Khóa kéo-thả tái sắp xếp thứ tự khi đang bật bộ lọc Tag, chỉ cho phép kéo đổi cột trạng thái** | Cho phép `arrayMove` trực tiếp trên danh sách đã lọc. | Tái sắp xếp trên tập con bị lọc dễ làm sai lệch vị trí tương đối của các task đang bị ẩn bởi bộ lọc. Khi `filterActive` bật, `KanbanBoard` vô hiệu hoá reorder nội bộ cột và chỉ cập nhật `status` khi thả sang cột khác (`src/features/todo/kanban-board.tsx`, `reorderTasks` tại `src/features/todo/use-todos.ts`). |
| **Tự thăng cấp cột theo hạn chót 1 chiều (`One-way Horizon Promotion`) theo lịch Thứ Hai – Chủ Nhật** | Gán cứng 2 chiều `status = statusForDueDate(dueDate)` mỗi lần render. | Gán 2 chiều sẽ đẩy ngược các task người dùng chủ động kéo sớm vào `Today` trở lại `This Week`/`This Month`. Chỉ thăng cấp khi `HORIZON_RANK[target] > HORIZON_RANK[current]` (và miễn trừ `doing`/`done`/task không hạn chót) vừa tự động gom việc đến hạn mỗi ngày mới, vừa tôn trọng thao tác kéo-thả làm sớm; chiều lùi chỉ kích hoạt khi người dùng chủ động dời `dueDate` trong popup (`promoteTaskByDueDate` tại `src/features/todo/use-todos.ts`). |
| **Local Hybrid Vector Search (`IndexedDB` `pt.vector-index` + OpenRouter `/embeddings` delta-hash + RRF) kèm mã tạm `T1..Tn`** | Chỉ dùng khớp chữ BM25; hoặc nạp toàn bộ `pt.todos`; hoặc tải model WASM ~110MB vào New Tab. | Khớp chữ thuần bỏ sót các câu đồng nghĩa tiếng Việt (*"dọn nhà"* vs *"Tổng vệ sinh nhà cửa"*, *"đi bác sĩ"* vs *"Khám sức khỏe định kỳ"*), còn WASM model làm nặng New Tab. Lưu `Float32Array` chuẩn hoá L2 cục bộ trong `IndexedDB` kèm mã băm `FNV-1a` giúp mỗi task chỉ gọi OpenRouter `/embeddings` đúng 1 lần khi sửa chữ (kéo-thả đổi cột không embed lại), quét 3.500+ vector dưới vài ms bằng tích vô hướng và xếp `TOP_MATCHED_TASKS` (`[T1..Tk]`) lên đầu prompt, chặn cứng lệnh `delete` (`src/features/ai/vector-store.ts`, `src/features/ai/openrouter-embeddings.ts`, `src/features/ai/ai-context-query.ts`). |
