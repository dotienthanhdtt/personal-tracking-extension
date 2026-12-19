import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useConfirm } from "../../components/confirm-dialog";
import { IconButton } from "../../components/icon-button";
import { Modal } from "../../components/modal";
import { DatePicker } from "../../components/ui/date-picker";
import { cn } from "../../lib/cn";
import { isSubmitEnter } from "../../lib/keyboard";
import { TagPicker } from "./tag-picker";
import { TaskChecklist } from "./task-checklist";
import {
  STATUS_META,
  TASK_STATUSES,
  type Task,
  type TaskTag,
} from "./task-types";
import { isPlanningHorizon, statusForDueDate } from "./use-todos";

type TaskDetailDialogProps = {
  task: Task | null;
  tags: TaskTag[];
  onCreateTag: (name: string) => TaskTag | null;
  onDeleteTag: (id: string) => void;
  onClose: () => void;
  onPatch: (patch: Partial<Task>) => void;
  onDelete: () => void;
};

/** Trello-style inline task detail dialog with 50/50 Due Date + Tag picker. */
export function TaskDetailDialog({
  task,
  tags,
  onCreateTag,
  onDeleteTag,
  onClose,
  onPatch,
  onDelete,
}: TaskDetailDialogProps) {
  const confirm = useConfirm();
  const [editingTitle, setEditingTitle] = useState(false);
  const [editingDesc, setEditingDesc] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDesc(task.description);
      setEditingTitle(false);
      setEditingDesc(false);
    }
  }, [task?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!task) {
    return <Modal open={false} title="" onClose={onClose} children={null} />;
  }

  function commitTitle() {
    const clean = title.trim();
    if (clean && clean !== task!.title) onPatch({ title: clean });
    else setTitle(task!.title);
    setEditingTitle(false);
  }

  function commitDesc() {
    if (desc !== task!.description) onPatch({ description: desc });
    setEditingDesc(false);
  }

  async function handleDelete() {
    const ok = await confirm({
      title: "Xoá task?",
      message: `"${task!.title}" sẽ bị xoá vĩnh viễn, không khôi phục được.`,
      confirmLabel: "Xoá",
      danger: true,
    });
    if (ok) {
      onDelete();
      onClose();
    }
  }

  const statusPills = (
    <div className="flex flex-wrap gap-1.5">
      {TASK_STATUSES.map((s) => {
        const active = task.status === s;
        return (
          <button
            key={s}
            type="button"
            onClick={() => onPatch({ status: s })}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
              active
                ? "bg-accent-strong text-white"
                : "bg-surface-muted text-ink-soft hover:bg-surface-hover",
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                active ? "bg-white/80" : STATUS_META[s].dot,
              )}
            />
            {STATUS_META[s].label}
          </button>
        );
      })}
    </div>
  );

  const deleteAction = (
    <IconButton
      aria-label="Xoá task"
      title="Xoá task"
      onClick={handleDelete}
      className="bg-transparent text-ink-faint hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15"
    >
      <Trash2 size={16} />
    </IconButton>
  );

  return (
    <Modal
      open
      wide
      title={statusPills}
      headerAction={deleteAction}
      onClose={onClose}
    >
      <div className="space-y-5">
        {editingTitle ? (
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (isSubmitEnter(e)) commitTitle();
              if (e.key === "Escape") {
                e.stopPropagation();
                setTitle(task.title);
                setEditingTitle(false);
              }
            }}
            className="w-full rounded-[var(--radius-inner)] bg-surface-sunken px-3 py-2 text-lg font-semibold text-ink outline-none ring-2 ring-accent/40"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditingTitle(true)}
            className="-mx-2 block w-[calc(100%+1rem)] break-words rounded-[var(--radius-inner)] px-2 py-1 text-left text-lg font-semibold leading-snug text-ink transition-colors hover:bg-surface-sunken"
          >
            {task.title}
          </button>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-faint">
              Hạn chót
            </p>
            <DatePicker
              value={task.dueDate}
              onChange={(iso) =>
                onPatch(
                  iso && isPlanningHorizon(task.status)
                    ? { dueDate: iso, status: statusForDueDate(iso) }
                    : { dueDate: iso },
                )
              }
              placeholder="Thêm hạn chót"
            />
          </div>
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-faint">
              Tag
            </p>
            <TagPicker
              tags={tags}
              selectedIds={task.tagIds ?? []}
              onChange={(tagIds) => onPatch({ tagIds })}
              onCreateTag={onCreateTag}
              onDeleteTag={onDeleteTag}
            />
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-faint">
            Mô tả
          </p>
          {editingDesc ? (
            <textarea
              autoFocus
              rows={5}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              onBlur={commitDesc}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  setDesc(task.description);
                  setEditingDesc(false);
                }
              }}
              placeholder="Thêm chi tiết..."
              className="w-full resize-none rounded-[var(--radius-inner)] bg-surface-sunken p-3 text-sm leading-relaxed text-ink outline-none ring-2 ring-accent/40 placeholder:text-ink-faint"
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditingDesc(true)}
              className={cn(
                "block max-h-[34vh] w-full overflow-y-auto whitespace-pre-wrap break-words rounded-[var(--radius-inner)] bg-surface-sunken p-3 text-left text-sm leading-relaxed transition-colors hover:bg-surface-muted",
                task.description ? "text-ink" : "text-ink-faint",
              )}
            >
              {task.description || "Thêm chi tiết..."}
            </button>
          )}
        </div>

        <div>
          <TaskChecklist
            items={task.checklist ?? []}
            onChange={(checklist) => onPatch({ checklist })}
          />
        </div>
      </div>
    </Modal>
  );
}
