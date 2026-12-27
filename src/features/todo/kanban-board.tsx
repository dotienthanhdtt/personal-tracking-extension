import { useEffect, useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { Eye, EyeOff, Plus } from "lucide-react";
import { cn } from "../../lib/cn";
import { Tooltip } from "../../components/ui/tooltip";
import { SortableTaskCard, TaskCardBody } from "./task-card";
import {
  STATUS_META,
  TASK_STATUSES,
  type Task,
  type TaskStatus,
  type TaskTag,
} from "./task-types";
import { DONE_HIDE_DAYS, isArchivedDone } from "./use-todos";

type KanbanBoardProps = {
  byStatus: Record<TaskStatus, Task[]>;
  tagMap: Map<string, TaskTag>;
  showArchivedDone: boolean;
  onToggleArchivedDone: () => void;
  onReorder: (tasks: Task[]) => void;
  onOpen: (task: Task) => void;
  onDelete: (task: Task) => void;
  onAddTask: (status: TaskStatus) => void;
};

type Columns = Record<TaskStatus, string[]>;

const columnsFromStatus = (byStatus: Record<TaskStatus, Task[]>): Columns =>
  Object.fromEntries(
    TASK_STATUSES.map((s) => [s, byStatus[s].map((t) => t.id)]),
  ) as Columns;

/**
 * Prefer the column/card directly under the pointer so empty columns
 * (`This Month`, `This Week`, `Doing`, `Done`) are never shadowed by tall
 * cards in neighboring columns under `closestCorners`. Fall back to
 * `closestCorners` for keyboard dragging.
 */
const kanbanCollisionDetection: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  if (hits.length > 0) {
    const cardHit = hits.find(
      (c) => !(TASK_STATUSES as readonly string[]).includes(String(c.id)),
    );
    return cardHit ? [cardHit] : [hits[0]];
  }
  return closestCorners(args);
};

/** Six-column sortable kanban board (Backlog -> This Month -> This Week -> Today -> Doing -> Done). */
export function KanbanBoard({
  byStatus,
  tagMap,
  showArchivedDone,
  onToggleArchivedDone,
  onReorder,
  onOpen,
  onDelete,
  onAddTask,
}: KanbanBoardProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [columns, setColumns] = useState<Columns>(() =>
    columnsFromStatus(byStatus),
  );

  const taskMap = useMemo(() => {
    const m = new Map<string, Task>();
    for (const s of TASK_STATUSES) for (const t of byStatus[s]) m.set(t.id, t);
    return m;
  }, [byStatus]);

  useEffect(() => {
    if (!activeId) setColumns(columnsFromStatus(byStatus));
  }, [byStatus, activeId]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 140, tolerance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  function findColumn(id: string): TaskStatus | null {
    if ((TASK_STATUSES as readonly string[]).includes(id)) {
      return id as TaskStatus;
    }
    return TASK_STATUSES.find((s) => columns[s].includes(id)) ?? null;
  }

  function persist(next: Columns) {
    const flat: Task[] = [];
    for (const status of TASK_STATUSES) {
      for (const id of next[status]) {
        const t = taskMap.get(id);
        if (t) flat.push(t.status === status ? t : { ...t, status });
      }
    }
    onReorder(flat);
  }

  function handleDragStart(e: DragStartEvent) {
    setActiveId(e.active.id as string);
  }

  function handleDragOver(e: DragOverEvent) {
    const { active, over } = e;
    if (!over) return;
    const from = findColumn(active.id as string);
    const to = findColumn(over.id as string);
    if (!from || !to || from === to) return;

    setColumns((prev) => {
      const overItems = prev[to];
      const overIndex = overItems.indexOf(over.id as string);
      const insertAt = overIndex >= 0 ? overIndex : overItems.length;
      return {
        ...prev,
        [from]: prev[from].filter((id) => id !== active.id),
        [to]: [
          ...overItems.slice(0, insertAt),
          active.id as string,
          ...overItems.slice(insertAt),
        ],
      };
    });
  }

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    setActiveId(null);
    if (!over) return;
    const from = findColumn(active.id as string);
    const to = findColumn(over.id as string);
    if (!from || !to) return;

    let next = columns;
    if (from === to) {
      const items = columns[from];
      const oldIndex = items.indexOf(active.id as string);
      const newIndex = items.indexOf(over.id as string);
      if (newIndex !== -1 && oldIndex !== newIndex) {
        next = { ...columns, [from]: arrayMove(items, oldIndex, newIndex) };
        setColumns(next);
      }
    }
    persist(next);
  }

  const activeTask = activeId ? taskMap.get(activeId) : null;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={kanbanCollisionDetection}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <div className="flex h-full gap-2 overflow-x-auto pb-1 lg:grid lg:grid-cols-6 lg:overflow-x-visible lg:pb-0">
        {TASK_STATUSES.map((status) => (
          <Column
            key={status}
            status={status}
            ids={columns[status]}
            taskMap={taskMap}
            tagMap={tagMap}
            showArchived={showArchivedDone}
            onToggleArchived={onToggleArchivedDone}
            onOpen={onOpen}
            onDelete={onDelete}
            onAddTask={onAddTask}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={{ duration: 180 }}>
        {activeTask ? (
          <TaskCardBody task={activeTask} tagMap={tagMap} overlay />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function Column({
  status,
  ids,
  taskMap,
  tagMap,
  showArchived,
  onToggleArchived,
  onOpen,
  onDelete,
  onAddTask,
}: {
  status: TaskStatus;
  ids: string[];
  taskMap: Map<string, Task>;
  tagMap: Map<string, TaskTag>;
  showArchived: boolean;
  onToggleArchived: () => void;
  onOpen: (task: Task) => void;
  onDelete: (task: Task) => void;
  onAddTask: (status: TaskStatus) => void;
}) {
  const meta = STATUS_META[status];
  const { setNodeRef, isOver } = useDroppable({ id: status });

  const archivedIds =
    status === "done"
      ? ids.filter((id) => {
          const t = taskMap.get(id);
          return t ? isArchivedDone(t) : false;
        })
      : [];
  const visibleIds =
    archivedIds.length && !showArchived
      ? ids.filter((id) => !archivedIds.includes(id))
      : ids;

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex min-h-0 w-[164px] shrink-0 flex-col rounded-[var(--radius-inner)] bg-surface-muted p-2 transition-colors lg:w-auto lg:min-w-0",
        isOver && "bg-accent-soft/60",
      )}
    >
      <div className="mb-2 flex items-center gap-1.5 px-1 pt-1">
        <span className={cn("h-2 w-2 shrink-0 rounded-full", meta.dot)} />
        <span className="truncate text-xs font-semibold text-ink">
          {meta.label}
        </span>
        {archivedIds.length > 0 ? (
          <Tooltip
            label={
              showArchived
                ? `Ẩn ${archivedIds.length} task xong > ${DONE_HIDE_DAYS} ngày`
                : `Hiện ${archivedIds.length} task xong > ${DONE_HIDE_DAYS} ngày`
            }
          >
            <button
              type="button"
              aria-label={
                showArchived ? "Ẩn task Done cũ" : "Hiện lại task Done cũ"
              }
              onClick={onToggleArchived}
              className={cn(
                "grid h-5 w-5 shrink-0 place-items-center rounded-full transition-colors",
                showArchived
                  ? "bg-accent-soft text-accent-ink"
                  : "text-ink-faint hover:bg-surface-hover hover:text-ink-soft",
              )}
            >
              {showArchived ? <EyeOff size={12} /> : <Eye size={12} />}
            </button>
          </Tooltip>
        ) : null}
        <span className="ml-auto shrink-0 text-xs font-medium text-ink-faint">
          {visibleIds.length}
        </span>
      </div>
      <SortableContext items={visibleIds} strategy={verticalListSortingStrategy}>
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-0.5">
          {visibleIds.map((id) => {
            const task = taskMap.get(id);
            return task ? (
              <SortableTaskCard
                key={id}
                task={task}
                tagMap={tagMap}
                onClick={() => onOpen(task)}
                onDelete={() => onDelete(task)}
              />
            ) : null;
          })}
        </div>
      </SortableContext>
      {archivedIds.length ? (
        <button
          type="button"
          onClick={onToggleArchived}
          className="mt-1.5 flex shrink-0 items-center gap-1.5 rounded-[0.6rem] px-1.5 py-1 text-left text-[11px] font-medium text-ink-faint transition-colors hover:bg-surface-hover hover:text-ink-soft"
        >
          {showArchived ? (
            <>
              <EyeOff size={12} className="shrink-0" />
              <span className="truncate">Ẩn task &gt; {DONE_HIDE_DAYS} ngày</span>
            </>
          ) : (
            <>
              <Eye size={12} className="shrink-0" />
              <span className="truncate">
                Hiện {archivedIds.length} task cũ (&gt; {DONE_HIDE_DAYS} ngày)
              </span>
            </>
          )}
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => onAddTask(status)}
        className="mt-1.5 flex w-full shrink-0 items-center gap-1.5 rounded-[0.85rem] px-2 py-2 text-left text-[13px] font-medium text-ink-faint transition-colors hover:bg-surface-hover hover:text-ink-soft"
      >
        <Plus size={15} className="shrink-0" />
        Thêm task
      </button>
    </div>
  );
}
