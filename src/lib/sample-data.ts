import { toIsoDate } from "./date";
import { createId } from "./id";
import { AUTO_SEEDED_KEY, pushImmediateSyncPatch } from "./profile-sync";
import { suspendPersistence } from "./use-local-storage";
import type { Bookmark } from "../features/bookmarks/use-bookmarks";
import type { Habit } from "../features/habits/use-habits";
import { DEFAULT_TAGS } from "../features/todo/use-tags";
import type { Task, TaskStatus } from "../features/todo/task-types";

/** Tracker data keys — wiped by "clear", filled by "create sample". */
const DATA_KEYS = {
  todos: "pt.todos",
  tags: "pt.todo-tags",
  note: "pt.note",
  bookmarks: "pt.bookmarks",
  groups: "pt.bookmark-groups",
  hiddenRecent: "pt.hidden-recent-hosts",
  habits: "pt.habits",
} as const;

function isoInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

/** Epoch ms `days` from now (negative = past); used for done timestamps. */
function msInDays(days: number): number {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.getTime();
}

/** Demo tasks: title, description, due-day offset (null = no date), status, tagIds. */
const SAMPLE_TASKS: [string, string, number | null, TaskStatus, string[]][] = [
  ["Lên kế hoạch du lịch hè", "Chọn điểm đến, đặt vé và khách sạn cho cả nhà.", null, "backlog", ["tag-family"]],
  ["Dọn dẹp tủ quần áo", "Lọc đồ cũ không mặc để đem cho hoặc bán.", null, "backlog", ["tag-personal"]],
  ["Khám sức khỏe định kỳ", "Đặt lịch khám tổng quát ở bệnh viện.", 14, "this_month", ["tag-personal"]],
  ["Sơn lại phòng khách", "Chọn màu sơn, mua dụng cụ và lên lịch cuối tuần.", 20, "this_month", ["tag-family"]],
  ["Mua quà sinh nhật mẹ", "Tìm món mẹ thích, gói quà và viết thiệp.", 5, "this_week", ["tag-family", "tag-urgent"]],
  ["Đổi nhớt xe máy", "Mang xe ra tiệm bảo dưỡng định kỳ.", 3, "this_week", ["tag-personal"]],
  ["Đóng tiền điện nước", "Thanh toán hóa đơn tháng này trước hạn.", 0, "today", ["tag-urgent"]],
  ["Hoàn thiện báo cáo tuần", "Tổng hợp tiến độ và gửi cho team trước 5h chiều.", 0, "today", ["tag-work"]],
  ["Nấu cơm tối cho gia đình", "Thực đơn: canh chua, cá kho, rau luộc.", 0, "doing", ["tag-family"]],
  ["Học tiếng Anh mỗi ngày", "Hoàn thành bài học trên app, 30 phút.", 1, "doing", ["tag-personal"]],
  ["Review thiết kế sprint mới", "Kiểm tra UI flow và phản hồi trên Figma.", -1, "doing", ["tag-work", "tag-urgent"]],
  ["Gọi điện hỏi thăm ông bà", "Cuối tuần gọi về hỏi thăm sức khỏe.", -1, "done", ["tag-family"]],
  ["Đưa con đi học bơi", "Lớp học chiều thứ Bảy ở hồ bơi gần nhà.", -5, "done", ["tag-family"]],
  ["Thanh toán thẻ tín dụng", "Trả đủ dư nợ trước ngày sao kê.", -35, "done", ["tag-urgent"]],
  ["Tổng vệ sinh nhà cửa", "Lau nhà, giặt rèm, dọn ban công.", -45, "done", ["tag-family"]],
];

/** Demo shortcuts: url, title, group (kept brief so recent browser tiles shine). */
const SAMPLE_BOOKMARKS: [string, string, string][] = [
  ["https://mail.google.com", "Gmail", "Hằng ngày"],
  ["https://calendar.google.com", "Google Lịch", "Hằng ngày"],
  ["https://github.com", "GitHub", "Công việc"],
  ["https://www.youtube.com", "YouTube", "Giải trí"],
];

const SAMPLE_GROUPS = ["Hằng ngày", "Công việc", "Giải trí"];

const SAMPLE_NOTE = `Việc cần làm tuần này
- Đi siêu thị mua đồ ăn cho cả tuần
- Đặt lịch cắt tóc cuối tuần
- Nhắc con làm bài tập về nhà

Cần nhớ
- Sinh nhật mẹ ngày 20, đặt bánh kem
- Đóng học phí cho con đầu tháng
- Mang xe đi bảo dưỡng`;

function buildTasks(): Task[] {
  const now = Date.now();
  return SAMPLE_TASKS.map(([title, description, dueOffset, status, tagIds], i) => {
    const task: Task = {
      id: createId(),
      title,
      description,
      dueDate: dueOffset === null ? "" : isoInDays(dueOffset),
      status,
      tagIds,
      // Offset sample timestamps by > 2 minutes so seeded demo tasks don't trigger
      // the 1-minute "newly created task" border animation on first load.
      createdAt: now - 120_000 - (SAMPLE_TASKS.length - i) * 1000,
    };
    // Done demos carry a recent completion time (relative to today) so the
    // auto-hide / purge-old-done features have something to act on.
    if (status === "done") task.doneAt = msInDays(dueOffset ?? -1);
    return task;
  });
}

function buildBookmarks(): Bookmark[] {
  return SAMPLE_BOOKMARKS.map(([url, title, group], i) => ({
    id: createId(),
    url,
    title,
    group,
    createdAt: SAMPLE_BOOKMARKS.length - i,
  }));
}

function buildHabits(): Habit[] {
  return [
    { id: createId(), name: "Uống đủ nước", done: [0, -1, -2, -3].map(isoInDays) },
    { id: createId(), name: "Đọc sách 20 phút", done: [-1, -2, -4].map(isoInDays) },
    { id: createId(), name: "Tập thể dục", done: [0, -1].map(isoInDays) },
  ];
}

/** Write a full demo dataset into storage (no reload). */
export function writeSampleData() {
  const store = window.localStorage;
  store.setItem(DATA_KEYS.todos, JSON.stringify(buildTasks()));
  store.setItem(DATA_KEYS.tags, JSON.stringify(DEFAULT_TAGS));
  store.setItem(DATA_KEYS.note, JSON.stringify(SAMPLE_NOTE));
  store.setItem(DATA_KEYS.bookmarks, JSON.stringify(buildBookmarks()));
  store.setItem(DATA_KEYS.groups, JSON.stringify(SAMPLE_GROUPS));
  store.removeItem(DATA_KEYS.hiddenRecent);
  store.setItem(DATA_KEYS.habits, JSON.stringify(buildHabits()));
}

/** Seed a demo dataset only if the board has never held tasks. */
export function seedSampleDataIfEmpty() {
  if (window.localStorage.getItem(DATA_KEYS.todos) === null) {
    window.localStorage.setItem(AUTO_SEEDED_KEY, "1");
    writeSampleData();
  }
}

/** Overwrite every tracker with a full demo dataset, then reload to render it. */
export async function createSampleData() {
  // Stop in-memory fields (the debounced note) from flushing stale text over
  // the fresh sample data during the reload's pagehide.
  suspendPersistence();
  writeSampleData();
  const patch: Record<string, string | null> = {};
  for (const key of Object.values(DATA_KEYS)) {
    patch[key] = window.localStorage.getItem(key);
  }
  await pushImmediateSyncPatch(patch);
  window.location.reload();
}

/** Clear all tracker data and reload, keeping personalization settings. */
export async function clearData() {
  // Suspend writes first, else the note's pagehide flush re-saves it post-wipe.
  suspendPersistence();
  const patch: Record<string, string | null> = {};
  for (const key of Object.values(DATA_KEYS)) {
    window.localStorage.removeItem(key);
    patch[key] = null;
  }
  await pushImmediateSyncPatch(patch);
  window.location.reload();
}
