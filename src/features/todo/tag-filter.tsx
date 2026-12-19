import { Check, Tag, X } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../components/ui/popover";
import { cn } from "../../lib/cn";
import type { TaskTag } from "./task-types";

type TagFilterProps = {
  tags: TaskTag[];
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
};

/** Header filter dropdown on TodoCard to filter tasks by one or more tags. */
export function TagFilter({ tags, selectedIds, onChange }: TagFilterProps) {
  const activeTags = tags.filter((t) => selectedIds.includes(t.id));
  const hasFilter = activeTags.length > 0;

  function toggle(id: string) {
    onChange(
      selectedIds.includes(id)
        ? selectedIds.filter((x) => x !== id)
        : [...selectedIds, id],
    );
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Lọc theo tag"
          className={cn(
            "flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors",
            hasFilter
              ? "bg-accent-soft text-accent-ink"
              : "bg-surface-muted text-ink-soft hover:text-ink",
          )}
        >
          <Tag size={14} />
          {hasFilter ? (
            <span className="max-w-[110px] truncate">
              {activeTags.length === 1
                ? activeTags[0].name
                : `${activeTags.length} tag`}
            </span>
          ) : (
            <span className="hidden sm:inline">Tag</span>
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-56 space-y-1.5 p-2.5">
        <div className="flex items-center justify-between px-1.5 pb-1">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
            Lọc theo tag
          </span>
          {hasFilter ? (
            <button
              type="button"
              onClick={() => onChange([])}
              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-accent-ink hover:underline"
            >
              <X size={11} />
              Bỏ lọc
            </button>
          ) : null}
        </div>

        {tags.length === 0 ? (
          <p className="px-2 py-3 text-center text-xs text-ink-faint">
            Chưa có tag nào
          </p>
        ) : (
          <div className="max-h-52 space-y-0.5 overflow-y-auto">
            {tags.map((tag) => {
              const active = selectedIds.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggle(tag.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-[0.65rem] px-2 py-1.5 text-left text-xs font-medium transition-colors",
                    active
                      ? "bg-surface-muted text-ink"
                      : "text-ink-soft hover:bg-surface-sunken hover:text-ink",
                  )}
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
              );
            })}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
