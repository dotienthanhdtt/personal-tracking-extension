import { Check, ChevronDown, Plus, Tag, Trash2, X } from "lucide-react";
import { useState } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../components/ui/popover";
import { Tooltip } from "../../components/ui/tooltip";
import { cn } from "../../lib/cn";
import { isSubmitEnter } from "../../lib/keyboard";
import type { TaskTag } from "./task-types";

type TagPickerProps = {
  tags: TaskTag[];
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  onCreateTag: (name: string) => TaskTag | null;
  onDeleteTag?: (id: string) => void;
};

/**
 * Dropdown tag selector matching DatePicker's height and styling, with inline
 * creation of new tags (assigned a random colour automatically).
 */
export function TagPicker({
  tags,
  selectedIds,
  onChange,
  onCreateTag,
  onDeleteTag,
}: TagPickerProps) {
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState("");

  const selectedTags = tags.filter((t) => selectedIds.includes(t.id));

  function toggleTag(id: string) {
    onChange(
      selectedIds.includes(id)
        ? selectedIds.filter((x) => x !== id)
        : [...selectedIds, id],
    );
  }

  function handleCreate() {
    const created = onCreateTag(newName);
    if (!created) return;
    if (!selectedIds.includes(created.id)) {
      onChange([...selectedIds, created.id]);
    }
    setNewName("");
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div
        className={cn(
          "flex items-center rounded-[var(--radius-inner)] bg-surface-muted transition-colors",
          "focus-within:bg-surface-sunken focus-within:ring-2 focus-within:ring-accent/40",
          open && "bg-surface-sunken ring-2 ring-accent/40",
        )}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(
              "flex min-w-0 flex-1 items-center gap-2 px-3.5 py-2.5 text-sm outline-none",
              selectedTags.length > 0 ? "text-ink" : "text-ink-faint",
            )}
          >
            <Tag size={15} className="shrink-0 text-ink-faint" />
            {selectedTags.length === 0 ? (
              <span className="flex-1 truncate text-left">Chọn tag</span>
            ) : (
              <span className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
                {selectedTags.slice(0, 2).map((tag) => (
                  <span
                    key={tag.id}
                    style={{
                      backgroundColor: `${tag.color}20`,
                      color: tag.color,
                    }}
                    className="inline-flex max-w-[96px] items-center gap-1 truncate rounded-full px-2 py-0.5 text-xs font-medium leading-tight"
                  >
                    <span
                      style={{ backgroundColor: tag.color }}
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                    />
                    <span className="truncate">{tag.name}</span>
                  </span>
                ))}
                {selectedTags.length > 2 ? (
                  <span className="shrink-0 text-xs font-medium text-ink-soft">
                    +{selectedTags.length - 2}
                  </span>
                ) : null}
              </span>
            )}
            <ChevronDown size={14} className="shrink-0 text-ink-faint" />
          </button>
        </PopoverTrigger>
        {selectedTags.length > 0 ? (
          <Tooltip label="Bỏ chọn tag">
            <button
              type="button"
              aria-label="Bỏ chọn tag"
              onClick={() => onChange([])}
              className="grid shrink-0 self-stretch place-items-center pr-2.5 text-ink-faint transition-colors hover:text-ink"
            >
              <X size={14} />
            </button>
          </Tooltip>
        ) : null}
      </div>

      <PopoverContent align="end" className="w-64 space-y-2.5 p-3">
        {tags.length > 0 ? (
          <div className="max-h-44 space-y-1 overflow-y-auto pr-0.5">
            {tags.map((tag) => {
              const active = selectedIds.includes(tag.id);
              return (
                <div
                  key={tag.id}
                  className="group flex items-center gap-1 rounded-[0.65rem] hover:bg-surface-muted"
                >
                  <button
                    type="button"
                    onClick={() => toggleTag(tag.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-xs font-medium text-ink"
                  >
                    <span
                      style={{ backgroundColor: tag.color }}
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                    />
                    <span className="flex-1 truncate">{tag.name}</span>
                    {active ? (
                      <Check size={14} className="shrink-0 text-accent-ink" />
                    ) : null}
                  </button>
                  {onDeleteTag ? (
                    <button
                      type="button"
                      aria-label={`Xoá tag ${tag.name}`}
                      onClick={() => onDeleteTag(tag.id)}
                      className="mr-1 grid h-6 w-6 shrink-0 place-items-center rounded-full text-ink-faint opacity-0 transition-opacity hover:bg-surface-hover hover:text-red-500 group-hover:opacity-100"
                    >
                      <Trash2 size={12} />
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}

        <div className="flex items-center gap-1.5 border-t border-line pt-2.5">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (isSubmitEnter(e)) {
                e.preventDefault();
                handleCreate();
              }
            }}
            placeholder="Thêm tag mới..."
            className="min-w-0 flex-1 rounded-[0.6rem] bg-surface-muted px-2.5 py-1.5 text-xs text-ink outline-none placeholder:text-ink-faint focus:ring-1 focus:ring-accent"
          />
          <button
            type="button"
            onClick={handleCreate}
            disabled={!newName.trim()}
            aria-label="Tạo tag"
            className="flex h-7 shrink-0 items-center gap-1 rounded-full bg-btn px-2.5 text-xs font-semibold text-btn-ink transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            <Plus size={12} />
            Thêm
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
