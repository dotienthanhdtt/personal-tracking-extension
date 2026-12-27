# Personal Tracker

Dashboard cá nhân một màn hình theo phong cách **Minimalism Bento Grid** — gom **Todo**, **Bookmark (Speed-Dial)**, **Ghi chú**, **Pomodoro** và **Thói quen** vào cùng một không gian làm việc. Toàn bộ dữ liệu lưu cục bộ trên `localStorage` của trình duyệt (không backend ngoài, không tài khoản), chạy được cả dưới dạng **Web App** lẫn **Microsoft Edge / Chrome New Tab Extension (Manifest V3)** và tự động đồng bộ thời gian thực giữa mọi Profile trình duyệt trên máy qua Local Helper chạy ngầm cùng macOS.

## Bắt đầu nhanh

Các lệnh làm việc được định nghĩa tại [`package.json`](package.json):

```bash
npm install
npm run dev            # Chạy Vite dev server (http://localhost:5173)
npm run build          # Kiểm tra TypeScript + build production vào dist/
npm run zip:ext        # Build + đóng gói personal-tracker-edge-extension.zip
npm run focus:install  # (macOS) Cài LaunchAgent tự bật cùng máy: đồng bộ đa Profile + Focus Mode
```

Hướng dẫn cài đặt chi tiết cho **Edge / Chrome Extension** và **macOS Focus Helper** xem tại [`docs/deployment-guide.md`](docs/deployment-guide.md).

## Tổng quan chức năng

| Khu vực | Vị trí trên Bento Grid | Điểm chính & Nơi sở hữu logic |
|---|---|---|
| **Todo** | Khối chính `2x2` bên trái trên | Kanban kéo-thả 6 cột (`Backlog` → `This Month` → `This Week` → `Today` → `Doing` → `Done`, tự động đẩy 1 chiều các task có hạn chót tiến dần về `Today` theo tuần lịch T2–CN và tháng lịch) + view **Lịch**; gắn/lọc **Tag** màu tự động random; viền chạy động 1 phút cho mọi task vừa tạo hoặc vừa cập nhật & nút xoá nhanh khi rê chuột trên thẻ; tự ẩn (không xoá) task `Done` quá 30 ngày kèm nút bật/tắt xem lại; nhấn nhanh **Double `Shift`** để bật/tắt lớp phủ trắng blur che toàn bộ màn hình (`src/features/todo/`, `src/app.tsx`). |
| **Task AI** | Nút nổi kéo-thả tự do toàn màn hình (`Cmd/Ctrl + I`) | Kéo đặt bất kỳ đâu trên màn hình và luôn nhớ vị trí cuối cùng (`pt.ai-position`); chat qua **OpenRouter** trả về strict JSON để tạo/cập nhật nhanh trạng thái, hạn chót, tag, checklist mà không bao giờ xoá task; tìm kiếm **Local Hybrid Vector Search** lưu vector trong `IndexedDB` (`pt.vector-index`, đồng bộ delta theo mã băm qua OpenRouter `/embeddings`) kết hợp từ khoá tiếng Việt bỏ dấu và mã ngắn `T1..Tn` (`src/features/ai/`). |
| **Bookmark** | Hàng dưới bên trái | Lưới ô vuông **Speed-Dial** kết hợp trang truy cập gần đây từ trình duyệt (`chrome.history` / `chrome.topSites`) với **Shortcut** tự ghim, lọc theo nhóm và gợi ý / tự điền URL + tiêu đề khi nhập (`src/features/bookmarks/`). |
| **Ghi chú** | Hàng dưới ở giữa | Khung soạn thảo văn bản thuần tự lưu có debounce + flush khi đóng tab, đếm từ trực tiếp (`src/features/notes/`). |
| **Header & Cài đặt** | Đỉnh cột phải | Hiển thị tên board + nút mở **Cài đặt** (đặt gọn ở cột phải để nhường trọn chiều cao cho các cột nội dung) (`src/components/dashboard-header.tsx`, `src/components/settings-modal.tsx`). |
| **Pomodoro** | Giữa cột phải | Bố cục 2 cột gọn (vòng đếm ngược bên trái tự co chữ cho mốc 3 chữ số, lưới preset `10` · `30` · `60` · `120` · `180` · `240` phút + điều khiển bên phải, không chia giờ nghỉ), nhấn nhanh **Double `Command` (`⌘`)** để bắt đầu/tạm dừng, đồng bộ thời gian thực giữa mọi tab/profile đang mở, tự bật/tắt **macOS Focus Mode** ngầm qua Local Helper mà không hiện popup trình duyệt (`src/features/pomodoro/`). |
| **Thói quen** | Cuối cột phải | Theo dõi hoàn thành hằng ngày, chuỗi ngày liên tiếp (streak) và lịch sử 7 ngày gần nhất (`src/features/habits/`). |

## Chỉ mục tài liệu (`docs/`)

Bộ tài liệu dự án tổ chức theo layout `classic` (code giữ quyền sở hữu *WHAT/HOW*, tài liệu giữ *WHY/WHERE*):

- [`docs/project-overview-pdr.md`](docs/project-overview-pdr.md) — Mục tiêu sản phẩm, non-goals, thuật ngữ miền, quy tắc nghiệp vụ & quyền riêng tư.
- [`docs/codebase-summary.md`](docs/codebase-summary.md) — Bản đồ điều hướng điểm vào (entry points), ranh giới module và bảng phân quyền khoá `localStorage`.
- [`docs/system-architecture.md`](docs/system-architecture.md) — Ranh giới runtime (SPA, MV3 Extension, macOS LaunchAgent), điểm biến thiên và sổ quyết định kiến trúc (decision ledger).
- [`docs/design-guidelines.md`](docs/design-guidelines.md) — Tỷ lệ Bento Grid, hệ thống semantic token CSS, quy tắc tương phản và các ràng buộc thị giác bắt buộc.
- [`docs/code-standards.md`](docs/code-standards.md) — Quy ước đặt tên, giới hạn kích thước file, bảo toàn dữ liệu `localStorage`, xử lý bàn phím/IME và quy trình kiểm chứng.
- [`docs/deployment-guide.md`](docs/deployment-guide.md) — Đóng gói Web / Edge Extension, vận hành macOS Focus LaunchAgent và các bảng tra cứu vận hành (operational routes).

> **Ghi chú về route tài liệu:**
> - Bỏ qua `docs/project-roadmap.md` vì dự án không có lộ trình cam kết dài hạn; các ý tưởng chưa cam kết chỉ ghi nhận ở mục câu hỏi mở trong [`docs/project-overview-pdr.md`](docs/project-overview-pdr.md).
> - [`docs/requirement.md`](docs/requirement.md) và [`docs/example.webp`](docs/example.webp) là đề bài khởi tạo ban đầu (tư liệu lịch sử, không phải nguồn quy chuẩn hiện hành).
