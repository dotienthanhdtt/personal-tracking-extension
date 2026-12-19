import { useEffect, useMemo, useState } from "react";
import {
  endOfCalendarMonthIso,
  endOfCalendarWeekIso,
  todayIso,
  toIsoDate,
} from "../../lib/date";
import { createId } from "../../lib/id";
import { useLocalStorage } from "../../lib/use-local-storage";
import {
  isTaskStatus,
  TASK_STATUSES,
  type Task,
  type TaskStatus,
} from "./task-types";

export type TaskDraft = Pick<
  Task,
  "title" | "description" | "dueDate" | "status" | "checklist" | "tagIds"
>;

const DAY_MS = 24 * 60 * 60 * 1000;
export const DONE_HIDE_DAYS = 30;

const HORIZON_RANK: Partial<Record<TaskStatus, number>> = {
  backlog: 0,
  this_month: 1,
  this_week: 2,
  today: 3,
};

export function isPlanningHorizon(status: TaskStatus): boolean {
  return HORIZON_RANK[status] !== undefined;
}

/**
 * Map a `yyyy-mm-dd` due date to its calendar horizon column:
 * - `<= today` -> `today`
 * - `<= Sunday of current Mon–Sun week` -> `this_week`
 * - `<= last day of current calendar month` -> `this_month`
 * - further out -> `backlog`
 * Empty `dueDate` defaults to `today` for newly created undated tasks.
 */
export function statusForDueDate(
  dueDate: string,
  now: Date = new Date(),
): TaskStatus {
  if (!dueDate) return "today";
  if (dueDate <= toIsoDate(now)) return "today";
  if (dueDate <= endOfCalendarWeekIso(now)) return "this_week";
  if (dueDate <= endOfCalendarMonthIso(now)) return "this_month";
  return "backlog";
}

function migrateLegacyStatus(
  rawStatus: string,
  dueDate: string,
  now: Date,
): TaskStatus {
  if (isTaskStatus(rawStatus)) return rawStatus;
  if (rawStatus === "todo") return statusForDueDate(dueDate, now);
  return "backlog";
}

/**
 * One-way horizon promotion: advances dated tasks along
 * `backlog -> this_month -> this_week -> today` as calendar deadlines approach,
 * without ever pulling manually promoted tasks backward or touching `doing`/`done`.
 */
export function promoteTaskByDueDate(
  task: Task,
  now: Date = new Date(),
): Task {
  const migrated = migrateLegacyStatus(task.status as string, task.dueDate, now);
  let nextStatus = migrated;

  const currentRank = HORIZON_RANK[migrated];
  if (task.dueDate && currentRank !== undefined) {
    const target = statusForDueDate(task.dueDate, now);
    const targetRank = HORIZON_RANK[target];
    if (targetRank !== undefined && targetRank > currentRank) {
      nextStatus = target;
    }
  }

  return nextStatus === task.status ? task : { ...task, status: nextStatus };
}

/** Done tasks completed more than 30 days ago are hidden (never deleted). */
export function isArchivedDone(t: Task): boolean {
  return (
    t.status === "done" &&
    t.doneAt != null &&
    Date.now() - t.doneAt > DONE_HIDE_DAYS * DAY_MS
  );
}

function stampDone(tasks: Task[], now: Date = new Date()): Task[] {
  const nowMs = now.getTime();
  return tasks.map((raw) => {
    const t = promoteTaskByDueDate(raw, now);
    if (t.status === "done") return t.doneAt != null ? t : { ...t, doneAt: nowMs };
    return t.doneAt != null ? { ...t, doneAt: undefined } : t;
  });
}

export function groupTasksByStatus(list: Task[]): Record<TaskStatus, Task[]> {
  const groups = Object.fromEntries(
    TASK_STATUSES.map((s) => [s, [] as Task[]]),
  ) as Record<TaskStatus, Task[]>;
  for (const task of list) groups[task.status].push(task);
  return groups;
}

/** Source of truth for tasks with auto-horizon promotion + CRUD + filter-safe reorder. */
export function useTodos() {
  const [rawTasks, setRawTasks] = useLocalStorage<Task[]>("pt.todos", []);
  const [todayKey, setTodayKey] = useState(todayIso);

  // Detect midnight rollover or waking from sleep so open tabs auto-promote tasks.
  useEffect(() => {
    const refreshDay = () => {
      const next = todayIso();
      setTodayKey((prev) => (prev === next ? prev : next));
    };
    const id = window.setInterval(refreshDay, 60_000);
    window.addEventListener("focus", refreshDay);
    document.addEventListener("visibilitychange", refreshDay);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", refreshDay);
      document.removeEventListener("visibilitychange", refreshDay);
    };
  }, []);

  const tasks = useMemo(() => {
    const now = new Date();
    return rawTasks.map((t) => promoteTaskByDueDate(t, now));
    // `todayKey` intentionally triggers re-evaluation on calendar day rollover.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawTasks, todayKey]);

  useEffect(() => {
    const now = new Date();
    const needsSync = rawTasks.some(
      (t) => promoteTaskByDueDate(t, now).status !== t.status,
    );
    if (needsSync) {
      setRawTasks((prev) => prev.map((t) => promoteTaskByDueDate(t, now)));
    }
  }, [rawTasks, todayKey, setRawTasks]);

  const setTasks: typeof setRawTasks = (updater) =>
    setRawTasks((prev) =>
      stampDone(typeof updater === "function" ? updater(prev) : updater),
    );

  const byStatus = useMemo(() => groupTasksByStatus(tasks), [tasks]);

  function addTask(draft: TaskDraft) {
    const now = Date.now();
    setTasks((prev) => [
      { ...draft, id: createId(), createdAt: now, updatedAt: now },
      ...prev,
    ]);
  }

  function patchTask(id: string, patch: Partial<Omit<Task, "id" | "createdAt">>) {
    const now = Date.now();
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...patch, updatedAt: now } : t)),
    );
  }

  function reorderTasks(next: Task[]) {
    const now = Date.now();
    setTasks((prev) => {
      const prevStatus = new Map(prev.map((t) => [t.id, t.status]));
      const stamped = next.map((t) => {
        const old = prevStatus.get(t.id);
        return old && old !== t.status ? { ...t, updatedAt: now } : t;
      });
      if (stamped.length === prev.length) return stamped;
      const seen = new Set(stamped.map((t) => t.id));
      const hidden = prev.filter((t) => !seen.has(t.id));
      return [...stamped, ...hidden];
    });
  }

  function removeTask(id: string) {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }

  function detachTagFromTasks(tagId: string) {
    setTasks((prev) =>
      prev.map((t) =>
        t.tagIds?.includes(tagId)
          ? { ...t, tagIds: t.tagIds.filter((id) => id !== tagId) }
          : t,
      ),
    );
  }

  return {
    tasks,
    byStatus,
    mutateTasks: setTasks,
    addTask,
    patchTask,
    reorderTasks,
    removeTask,
    detachTagFromTasks,
  };
}
