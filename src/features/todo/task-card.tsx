import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CalendarClock, ListChecks, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Tooltip } from "../../components/ui/tooltip";
import { cn } from "../../lib/cn";
import { dueState, formatShortDate } from "../../lib/date";
import type { Task, TaskTag } from "./task-types";

/** Newly created or updated tasks animate their border for 60s so changes stand out. */
export const FRESH_TASK_HIGHLIGHT_MS = 60_000;

export function taskActivityTimestamp(task: Pick<Task, "createdAt" | "updatedAt">): number {
  return Math.max(task.createdAt, task.updatedAt ?? 0);
}

export function useIsFreshTask(activityAt: number): boolean {
  const [fresh, setFresh] = useState(
    () => FRESH_TASK_HIGHLIGHT_MS - (Date.now() - activityAt) > 0,
  );

  useEffect(() => {
    const remaining = FRESH_TASK_HIGHLIGHT_MS - (Date.now() - activityAt);
    if (remaining <= 0) {
      setFresh(false);
      return;
    }
    setFresh(true);
    const id = window.setTimeout(() => setFresh(false), remaining);
    return () => window.clearTimeout(id);
  }, [activityAt]);

  return fresh;
}

export function SortableTaskCard({
  task,
  tagMap,
  onClick,
  onDelete,
}: {
  task: Task;
  tagMap: Map<string, TaskTag>;
  onClick: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: task.id });
  const isFresh = useIsFreshTask(taskActivityTimestamp(task));

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("group relative w-full", isDragging && "opacity-40")}
    >
      <button
        type="button"
        onClick={onClick}
        {...attributes}
        {...listeners}
        className={cn(
          "w-full cursor-grab rounded-[0.85rem] p-2.5 text-left outline-none active:cursor-grabbing",
          !isFresh &&
            "bg-surface ring-1 ring-inset ring-transparent hover:ring-line focus-visible:ring-accent/50",
          isFresh && "pt-fresh-task-border",
        )}
      >
        <TaskCardBody task={task} tagMap={tagMap} />
      </button>

      {!isDragging ? (
        <Tooltip label="Xoá task">
          <button
            type="button"
            aria-label={`Xoá ${task.title}`}
            onClick={onDelete}
            className={cn(
              "absolute right-1.5 top-1.5 z-10 grid h-6 w-6 place-items-center rounded-full border border-line bg-surface text-ink-faint",
              "opacity-0 transition-all group-hover:opacity-100 focus-visible:opacity-100",
              "hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:hover:border-red-500/30 dark:hover:bg-red-500/20 dark:hover:text-red-300",
            )}
          >
            <Trash2 size={12} />
          </button>
        </Tooltip>
      ) : null}
    </div>
  );
}

/** Visual content of a task card, shared by column items and drag overlay. */
export function TaskCardBody({
  task,
  tagMap,
  overlay,
}: {
  task: Task;
  tagMap: Map<string, TaskTag>;
  overlay?: boolean;
}) {
  const due = dueState(task.dueDate);
  const checklistTotal = task.checklist?.length ?? 0;
  const checklistDone = task.checklist?.filter((c) => c.done).length ?? 0;
  const resolvedTags = (task.tagIds ?? [])
    .map((id) => tagMap.get(id))
    .filter((t): t is TaskTag => Boolean(t));

  const content = (
    <>
      {resolvedTags.length > 0 ? (
        <div className="mb-1.5 flex flex-wrap gap-1 pr-5">
          {resolvedTags.map((tag) => (
            <span
              key={tag.id}
              style={{
                backgroundColor: `${tag.color}20`,
                color: tag.color,
              }}
              className="inline-flex max-w-full items-center gap-1 truncate rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none"
            >
              <span
                style={{ backgroundColor: tag.color }}
                className="h-1.5 w-1.5 shrink-0 rounded-full"
              />
              <span className="truncate">{tag.name}</span>
            </span>
          ))}
        </div>
      ) : null}

      <p
        className={cn(
          "line-clamp-2 text-[13px] font-medium leading-snug text-ink",
          resolvedTags.length === 0 && "pr-5",
        )}
      >
        {task.title}
      </p>

      {task.description && task.status !== "done" ? (
        <p className="mt-1 line-clamp-2 text-xs leading-snug text-ink-faint">
          {task.description}
        </p>
      ) : null}

      {task.status !== "done" && (task.dueDate || checklistTotal > 0) ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {task.dueDate ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
                (due === "overdue" || due === "today") &&
                  "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300",
                due === "upcoming" && "bg-surface-muted text-ink-soft",
              )}
            >
              <CalendarClock size={12} />
              {formatShortDate(task.dueDate)}
            </span>
          ) : null}
          {checklistTotal > 0 ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums",
                checklistDone === checklistTotal
                  ? "bg-accent-soft text-accent-ink"
                  : "bg-surface-muted text-ink-soft",
              )}
            >
              <ListChecks size={12} />
              {checklistDone}/{checklistTotal}
            </span>
          ) : null}
        </div>
      ) : null}
    </>
  );

  if (overlay) {
    return (
      <div className="w-[164px] cursor-grabbing rounded-[0.85rem] bg-surface p-2.5 text-left sm:w-52">
        {content}
      </div>
    );
  }
  return content;
}
