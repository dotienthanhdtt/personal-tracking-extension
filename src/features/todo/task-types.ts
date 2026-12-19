/** Workflow columns for the kanban board, in display order. */
export const TASK_STATUSES = [
  "backlog",
  "this_month",
  "this_week",
  "today",
  "doing",
  "done",
] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

/** A single "việc cần làm" line inside a task. */
export type ChecklistItem = { id: string; text: string; done: boolean };

/** User-defined colour tag that can be attached to tasks. */
export type TaskTag = {
  id: string;
  name: string;
  color: string;
};

export const TAG_COLORS = [
  "#e11d48",
  "#ea580c",
  "#d97706",
  "#65a30d",
  "#059669",
  "#0d9488",
  "#0284c7",
  "#2563eb",
  "#4f46e5",
  "#7c3aed",
  "#c026d3",
  "#db2777",
] as const;

export type Task = {
  id: string;
  title: string;
  description: string;
  /** ISO date string (yyyy-mm-dd) or empty when no due date. */
  dueDate: string;
  status: TaskStatus;
  createdAt: number;
  /** Epoch ms of most recent create or update; drives 60s highlight border. */
  updatedAt?: number;
  /** Epoch ms when the task entered "done"; used to fold away old done tasks. */
  doneAt?: number;
  /** Optional checklist of subtasks. */
  checklist?: ChecklistItem[];
  /** Optional colour tag ids attached to this task. */
  tagIds?: string[];
};

export function isTaskStatus(value: string): value is TaskStatus {
  return (TASK_STATUSES as readonly string[]).includes(value);
}

export const STATUS_META: Record<
  TaskStatus,
  { label: string; dot: string; chip: string }
> = {
  backlog: {
    label: "Backlog",
    dot: "bg-zinc-400",
    chip: "bg-surface-muted text-ink-soft",
  },
  this_month: {
    label: "This Month",
    dot: "bg-violet-500",
    chip: "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  },
  this_week: {
    label: "This Week",
    dot: "bg-indigo-500",
    chip: "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
  },
  today: {
    label: "Today",
    dot: "bg-sky-500",
    chip: "bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  },
  doing: {
    label: "Doing",
    dot: "bg-amber-500",
    chip: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  },
  done: {
    label: "Done",
    dot: "bg-accent",
    chip: "bg-accent-soft text-accent-ink",
  },
};
