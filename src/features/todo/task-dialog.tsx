import { useEffect, useState } from "react";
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
import {
  isPlanningHorizon,
  statusForDueDate,
  type TaskDraft,
} from "./use-todos";

type TaskDialogProps = {
  open: boolean;
  task: Task | null;
  tags: TaskTag[];
  onCreateTag: (name: string) => TaskTag | null;
  onDeleteTag: (id: string) => void;
  onClose: () => void;
  onSubmit: (draft: TaskDraft) => void;
};

const EMPTY: TaskDraft = {
  title: "",
  description: "",
  dueDate: "",
  status: "today",
  checklist: [],
  tagIds: [],
};

/**
 * Create dialog with 50/50 Due Date (left) & colour Tag dropdown (right).
 */
export function TaskDialog({
  open,
  task,
  tags,
  onCreateTag,
  onDeleteTag,
  onClose,
  onSubmit,
}: TaskDialogProps) {
  const [draft, setDraft] = useState<TaskDraft>(EMPTY);

  useEffect(() => {
    if (!open) return;
    setDraft(
      task
        ? {
            title: task.title,
            description: task.description,
            dueDate: task.dueDate,
            status: task.status,
            checklist: task.checklist ?? [],
            tagIds: task.tagIds ?? [],
          }
        : EMPTY,
    );
  }, [open, task]);

  function submit() {
    if (!draft.title.trim()) return;
    onSubmit({ ...draft, title: draft.title.trim() });
    onClose();
  }

  const statusPills = (
    <div className="flex flex-wrap gap-1.5">
      {TASK_STATUSES.map((s) => {
        const active = draft.status === s;
        return (
          <button
            key={s}
            type="button"
            onClick={() => setDraft((d) => ({ ...d, status: s }))}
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

  return (
    <Modal open={open} wide title={statusPills} onClose={onClose}>
      <div className="space-y-5">
        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-faint">
            Tiêu đề
          </p>
          <input
            autoFocus
            value={draft.title}
            onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
            onKeyDown={(e) => {
              if (isSubmitEnter(e)) submit();
            }}
            placeholder="Tên task..."
            className="w-full rounded-[var(--radius-inner)] bg-surface-muted px-3.5 py-2.5 text-sm text-ink outline-none transition-colors placeholder:text-ink-faint focus:bg-surface-sunken focus:ring-2 focus:ring-accent/40"
          />
        </div>

        {/* Hàng Hạn chót chia đôi: trái Hạn chót, phải Dropdown Tag */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-faint">
              Hạn chót
            </p>
            <DatePicker
              value={draft.dueDate}
              onChange={(iso) =>
                setDraft((d) => ({
                  ...d,
                  dueDate: iso,
                  status:
                    iso && isPlanningHorizon(d.status)
                      ? statusForDueDate(iso)
                      : d.status,
                }))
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
              selectedIds={draft.tagIds ?? []}
              onChange={(tagIds) => setDraft((d) => ({ ...d, tagIds }))}
              onCreateTag={onCreateTag}
              onDeleteTag={onDeleteTag}
            />
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-faint">
            Mô tả
          </p>
          <textarea
            rows={4}
            value={draft.description}
            onChange={(e) =>
              setDraft((d) => ({ ...d, description: e.target.value }))
            }
            placeholder="Thêm chi tiết (không bắt buộc)"
            className="w-full resize-none rounded-[var(--radius-inner)] bg-surface-muted p-3 text-sm leading-relaxed text-ink outline-none transition-colors placeholder:text-ink-faint focus:bg-surface-sunken focus:ring-2 focus:ring-accent/40"
          />
        </div>

        <div>
          <TaskChecklist
            items={draft.checklist ?? []}
            onChange={(checklist) => setDraft((d) => ({ ...d, checklist }))}
          />
        </div>

        <button
          type="button"
          onClick={submit}
          className="w-full rounded-full bg-btn py-2.5 text-sm font-semibold text-btn-ink transition-colors hover:opacity-90"
        >
          Thêm task
        </button>
      </div>
    </Modal>
  );
}
