import {
  Calendar,
  Eye,
  EyeOff,
  KanbanSquare,
  ListChecks,
  Plus,
} from "lucide-react";
import { useMemo, useState } from "react";
import { BentoCard } from "../../components/bento-card";
import { Tooltip } from "../../components/ui/tooltip";
import { cn } from "../../lib/cn";
import { useDoubleShift } from "../../lib/keyboard";
import { useLocalStorage } from "../../lib/use-local-storage";
import { FloatingAiAssistant } from "../ai/floating-ai-assistant";
import { CalendarView } from "./calendar-view";
import { KanbanBoard } from "./kanban-board";
import { TagFilter } from "./tag-filter";
import { TaskDetailDialog } from "./task-detail-dialog";
import { TaskDialog } from "./task-dialog";
import type { Task, TaskStatus } from "./task-types";
import { useTags } from "./use-tags";
import {
  DONE_HIDE_DAYS,
  groupTasksByStatus,
  isArchivedDone,
  statusForDueDate,
  useTodos,
} from "./use-todos";

type View = "board" | "calendar";

type TodoCardProps = { className?: string };

const EMPTY_GROUPS = groupTasksByStatus([]);

/**
 * Main 2x2 tracker: kanban board or calendar over the same task list.
 * Double-tapping `Shift` toggles privacy mode to hide/reveal all task cards.
 */
export function TodoCard({ className }: TodoCardProps) {
  const {
    tasks,
    mutateTasks,
    addTask,
    patchTask,
    reorderTasks,
    removeTask,
    detachTagFromTasks,
  } = useTodos();
  const { tags, tagMap, addTag, removeTag } = useTags();

  const [view, setView] = useLocalStorage<View>("pt.todo-view", "board");
  const [tasksHidden, setTasksHidden] = useLocalStorage(
    "pt.tasks-hidden",
    false,
  );
  const [filterTagIds, setFilterTagIds] = useState<string[]>([]);
  const [showArchivedDone, setShowArchivedDone] = useState(false);
  const [createTask, setCreateTask] = useState<Task | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  useDoubleShift(() => {
    setTasksHidden((prev) => {
      const next = !prev;
      if (next) setDetailId(null);
      return next;
    });
  });

  const detailTask =
    !tasksHidden && detailId
      ? (tasks.find((t) => t.id === detailId) ?? null)
      : null;

  const activeFilterIds = useMemo(
    () => filterTagIds.filter((id) => tagMap.has(id)),
    [filterTagIds, tagMap],
  );

  const filteredTasks = useMemo(() => {
    if (activeFilterIds.length === 0) return tasks;
    return tasks.filter((t) =>
      t.tagIds?.some((id) => activeFilterIds.includes(id)),
    );
  }, [tasks, activeFilterIds]);

  const archivedDoneCount = useMemo(
    () => (tasksHidden ? 0 : filteredTasks.filter(isArchivedDone).length),
    [filteredTasks, tasksHidden],
  );

  const filteredByStatus = useMemo(
    () => (tasksHidden ? EMPTY_GROUPS : groupTasksByStatus(filteredTasks)),
    [filteredTasks, tasksHidden],
  );

  const calendarTasks = useMemo(() => {
    if (tasksHidden) return [];
    return showArchivedDone
      ? filteredTasks
      : filteredTasks.filter((t) => !isArchivedDone(t));
  }, [filteredTasks, showArchivedDone, tasksHidden]);

  function handleDeleteTag(tagId: string) {
    removeTag(tagId);
    detachTagFromTasks(tagId);
    setFilterTagIds((prev) => prev.filter((id) => id !== tagId));
  }

  function openNew(opts: { dueDate?: string; status?: TaskStatus } = {}) {
    const dueDate = opts.dueDate ?? "";
    setCreateTask({
      ...BLANK,
      dueDate,
      status: opts.status ?? statusForDueDate(dueDate),
      tagIds: activeFilterIds,
    } as Task);
  }

  return (
    <BentoCard
      icon={ListChecks}
      title="Todo"
      scrollBody={false}
      className={className}
      action={
        <>
          {archivedDoneCount > 0 ? (
            <Tooltip
              label={
                showArchivedDone
                  ? `Ẩn ${archivedDoneCount} task Done > ${DONE_HIDE_DAYS} ngày`
                  : `Hiện lại ${archivedDoneCount} task Done > ${DONE_HIDE_DAYS} ngày`
              }
            >
              <button
                type="button"
                onClick={() => setShowArchivedDone((s) => !s)}
                className={cn(
                  "flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors",
                  showArchivedDone
                    ? "bg-accent-soft text-accent-ink"
                    : "bg-surface-muted text-ink-soft hover:text-ink",
                )}
              >
                {showArchivedDone ? <EyeOff size={14} /> : <Eye size={14} />}
                <span className="hidden xl:inline">
                  {showArchivedDone
                    ? "Ẩn Done cũ"
                    : `Done cũ (${archivedDoneCount})`}
                </span>
              </button>
            </Tooltip>
          ) : null}

          <TagFilter
            tags={tags}
            selectedIds={activeFilterIds}
            onChange={setFilterTagIds}
          />
          <div className="flex items-center gap-1 rounded-full bg-surface-muted p-1">
            <ViewTab
              active={view === "board"}
              onClick={() => setView("board")}
              label="Board"
            >
              <KanbanSquare size={15} />
              <span className="hidden sm:inline">Board</span>
            </ViewTab>
            <ViewTab
              active={view === "calendar"}
              onClick={() => setView("calendar")}
              label="Lịch"
            >
              <Calendar size={15} />
              <span className="hidden sm:inline">Lịch</span>
            </ViewTab>
          </div>
          <button
            type="button"
            onClick={() => openNew()}
            className="flex h-9 items-center gap-1.5 rounded-full bg-btn pl-3 pr-3.5 text-[13px] font-semibold text-btn-ink transition-colors hover:opacity-90"
          >
            <Plus size={16} />
            Thêm task
          </button>
        </>
      }
    >
      {view === "board" ? (
        <KanbanBoard
          byStatus={filteredByStatus}
          tagMap={tagMap}
          showArchivedDone={showArchivedDone}
          onToggleArchivedDone={() => setShowArchivedDone((s) => !s)}
          onReorder={reorderTasks}
          onOpen={(task) => setDetailId(task.id)}
          onDelete={(task) => removeTask(task.id)}
          onAddTask={(status) => openNew({ status })}
        />
      ) : (
        <CalendarView
          tasks={calendarTasks}
          onOpen={(task) => setDetailId(task.id)}
          onCreateOn={(date) => openNew({ dueDate: date })}
        />
      )}

      <TaskDialog
        open={createTask !== null}
        task={createTask}
        tags={tags}
        onCreateTag={addTag}
        onDeleteTag={handleDeleteTag}
        onClose={() => setCreateTask(null)}
        onSubmit={addTask}
      />

      <TaskDetailDialog
        task={detailTask}
        tags={tags}
        onCreateTag={addTag}
        onDeleteTag={handleDeleteTag}
        onClose={() => setDetailId(null)}
        onPatch={(patch) => detailId && patchTask(detailId, patch)}
        onDelete={() => detailId && removeTask(detailId)}
      />

      <FloatingAiAssistant
        tasks={tasks}
        tags={tags}
        tasksHidden={tasksHidden}
        onCreateTag={addTag}
        mutateTasks={mutateTasks}
        onOpenTask={(id) => {
          if (!tasksHidden) setDetailId(id);
        }}
      />
    </BentoCard>
  );
}

const BLANK = {
  id: "",
  title: "",
  description: "",
  dueDate: "",
  status: "today" as const,
  createdAt: 0,
  tagIds: [] as string[],
};

function ViewTab({
  active,
  onClick,
  label,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cn(
        "flex h-7 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors",
        active ? "bg-surface text-ink" : "text-ink-soft hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}
