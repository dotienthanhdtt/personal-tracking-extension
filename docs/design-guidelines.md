# Design Guidelines

Tài liệu này ghi lại các quy tắc thị giác và lý do thiết kế mà chỉ đọc class Tailwind lẻ tẻ sẽ không thấy hết. Nguồn token thực thi nằm tại [`src/index.css`](../src/index.css) và [`src/lib/settings.ts`](../src/lib/settings.ts).

## Triết lý bố cục Minimalism Bento Grid

- **Một khung nhìn duy nhất, không có thanh header toàn trang:** Toàn bộ chiều cao màn hình (`100dvh`) dành trọn cho lưới Bento; tên board và nút Cài đặt được thu gọn vào thẻ đầu cột phải ([`src/components/dashboard-header.tsx`](../src/components/dashboard-header.tsx)) để khối Todo và cột phải đạt chiều cao tối đa.
- **Tỷ lệ lưới bất đối xứng theo tần suất sử dụng ([`src/app.tsx`](../src/app.tsx)):**
  - **Chiều ngang (`8fr : 8fr : minmax(236px, 3fr)`):** Cột phải (Header + Pomodoro + Thói quen) được thu hẹp gọn đúng bằng ngưỡng hiển thị đồng hồ 2 cột và hàng thói quen; 2 phần rộng bên trái dành cho 6 cột Kanban và lưới Speed-Dial / Ghi chú.
  - **Chiều dọc (`11fr : 11fr : 8fr`):** Hàng đáy (Bookmark + Ghi chú) giảm 1/3 chiều cao so với 2 hàng trên để ưu tiên không gian dọc cho bảng công việc.
- **Quy tắc bo góc lồng nhau (Nested Radii):** Khung vỏ mờ bên ngoài (`2rem` / `rounded-[2rem]`) > thẻ `BentoCard` (`--radius-card: 1.75rem`) > phần tử con bên trong (`--radius-inner: 1rem`) > nút hành động & chip (`--radius-pill: 999px`). Bo góc lớp ngoài luôn lớn hơn lớp trong để viền song song đồng tâm.
- **Khung thẻ đồng nhất:** Mọi phân khu đều bọc qua [`BentoCard`](../src/components/bento-card.tsx) với chiều cao tiêu đề cố định (`icon` + `title` bên trái, `action` bên phải).

## Hệ thống màu & Tương phản động

- **Tách bạch nút hành động chính (`--color-btn`) khỏi màu chủ đạo (`--color-accent`):**
  - Nút CTA đặc (như *Thêm task*, *Shortcut*, *Bắt đầu*) luôn dùng cặp tương phản trung tính đen/trắng (`--color-btn` / `--color-btn-ink`), **không** đổi theo màu chủ đạo. Điều này giữ giao diện điềm tĩnh ngay cả khi người dùng chọn màu accent rực.
  - Màu chủ đạo (`--color-accent`) chỉ dành cho **điểm nhấn trạng thái đang chọn và sự hoàn thành**: tab/chip lọc đang mở, ô ngày hôm nay, dấu hoàn thành checklist/thói quen, vòng tiến độ Pomodoro.
  - Cảnh báo hạn chót/xoá dùng sắc đỏ, biểu tượng chuỗi streak dùng sắc hổ phách (amber).
- **Bảo toàn độ tương phản tự động (`src/lib/settings.ts`):**
  - `--color-accent-strong` được tính qua `darkenToLuminance(..., 0.183)` để chữ trắng trên nền màu chủ đạo luôn đạt chuẩn tương phản đọc rõ (~4.5:1 WCAG), kể cả khi người dùng chọn màu vàng sáng hay xanh ngọc trên color picker.
  - Màu nền đặc tuỳ chỉnh đi qua `clampBackgroundColor` (giới hạn độ chói `<= 0.3`) và ảnh nền ở chế độ tối tự phủ lớp làm dịu `rgba(0,0,0,0.5)` để lớp vỏ kính mờ (`--color-shell`) không bị loá mất ranh giới thẻ.
- **Màu Tag công việc:** Bảng 12 màu tại `TAG_COLORS` ([`src/features/todo/task-types.ts`](../src/features/todo/task-types.ts)) được cố định ở dải sắc độ trung-trầm đồng đều để vừa nổi bật dạng chấm màu + nền pha `color-mix`, vừa không đè thị giác lên tiêu đề task; hệ thống tự chọn ngẫu nhiên thay vì mở bảng chọn màu thủ công.

## Các ràng buộc thị giác bắt buộc (Hard Constraints)

1. **Không đổ bóng (`box-shadow`):** Phân lớp chiều sâu chỉ dùng độ trong suốt của `--color-shell`, nền bề mặt (`--color-surface`, `--color-surface-muted`, `--color-surface-sunken`) và đường viền mảnh `--color-line`. (Ngoại lệ duy nhất ở [`src/components/settings-modal.tsx`](../src/components/settings-modal.tsx): dùng `shadow-none` tường minh khi làm mờ hộp thoại xem trước màu).
2. **Không dùng Emoji trong giao diện:** Mọi biểu tượng sử dụng bộ icon nét mảnh thống nhất từ `lucide-react`.
3. **Con trỏ `pointer` cho mọi phần tử tương tác:** Đã khai báo toàn cục trong [`src/index.css`](../src/index.css) cho `button`, `a`, `[role="button"]`, `[role="tab"]`, `[draggable="true"]`; bất kỳ thẻ phi chuẩn nào gắn `onClick` đều bắt buộc thêm `cursor-pointer`.
4. **Ô Speed-Dial nhỏ gọn:** Lưới Bookmark dùng ô vuông tỷ lệ `aspect-square` kích thước tối thiểu `66px` (`minmax(66px, 1fr)`), hiển thị favicon ở tâm và nhãn cắt gọn 1 dòng bên dưới để chứa được nhiều lối tắt trong chiều cao hàng đáy đã thu gọn.
5. **Ẩn riêng tư tuyệt đối không để lại dấu vết UI:** Chế độ ẩn task bằng `Double Shift` chỉ làm trống vùng hiển thị card task; không thêm banner, icon khoá hay chip thông báo trạng thái lên header của thẻ Todo.
