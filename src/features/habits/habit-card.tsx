import { Check, Flame, Plus, Repeat, X } from "lucide-react";
import { useState } from "react";
import { Tooltip } from "../../components/ui/tooltip";
import { cn } from "../../lib/cn";
import { todayIso } from "../../lib/date";
import { currentStreak, last7Days, useHabits, type Habit } from "./use-habits";

/**
 * Daily habit tracker tailored for the slim right column: check off today,
 * view full habit title on row 1, and last-7-days dots + streak on row 2.
 */
export function HabitCard({ className }: { className?: string }) {
  const { habits, addHabit, removeHabit, toggleToday } = useHabits();
  const [draft, setDraft] = useState("");

  function submit() {
    addHabit(draft);
    setDraft("");
  }

  return (
    <section
      className={cn(
        "flex min-h-0 flex-col rounded-[var(--radius-card)] bg-surface",
        className,
      )}
    >
      <header className="flex h-12 shrink-0 items-center gap-2.5 px-3.5 pt-1">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[0.8rem] bg-surface-muted text-ink">
          <Repeat size={16} strokeWidth={2} />
        </span>
        <h2 className="flex-1 truncate text-sm font-semibold tracking-tight text-ink">
          Thói quen
        </h2>
      </header>

      <div className="flex min-h-0 flex-1 flex-col px-3.5 pb-3.5 pt-1">
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
          {habits.length === 0 ? (
            <p className="grid flex-1 place-items-center text-center text-xs text-ink-faint">
              Chưa có thói quen nào.
              <br />
              Thêm một mục bên dưới để bắt đầu.
            </p>
          ) : (
            habits.map((h) => (
              <HabitRow
                key={h.id}
                habit={h}
                onToggle={() => toggleToday(h.id)}
                onRemove={() => removeHabit(h.id)}
              />
            ))
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="mt-2.5 flex shrink-0 items-center gap-1.5"
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Thêm thói quen..."
            className="min-w-0 flex-1 rounded-[var(--radius-inner)] bg-surface-muted px-3 py-2 text-xs text-ink outline-none transition-colors placeholder:text-ink-faint focus:bg-surface-sunken focus:ring-2 focus:ring-accent/40"
          />
          <Tooltip label="Thêm thói quen">
            <button
              type="submit"
              aria-label="Thêm thói quen"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-btn text-btn-ink transition-colors hover:opacity-90"
            >
              <Plus size={15} />
            </button>
          </Tooltip>
        </form>
      </div>
    </section>
  );
}

function HabitRow({
  habit,
  onToggle,
  onRemove,
}: {
  habit: Habit;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const doneToday = habit.done.includes(todayIso());
  const streak = currentStreak(habit.done);

  return (
    <div className="group rounded-[var(--radius-inner)] bg-surface-sunken px-2.5 py-2">
      <div className="flex items-center gap-2">
        <Tooltip label={doneToday ? "Bỏ đánh dấu hôm nay" : "Đánh dấu hôm nay"}>
          <button
            type="button"
            onClick={onToggle}
            aria-label={doneToday ? "Bỏ đánh dấu hôm nay" : "Đánh dấu hôm nay"}
            className={cn(
              "grid h-4.5 w-4.5 shrink-0 place-items-center rounded-md border transition-colors",
              doneToday
                ? "border-transparent bg-accent-strong text-white"
                : "border-line text-transparent hover:border-ink-faint",
            )}
          >
            <Check size={12} strokeWidth={3} />
          </button>
        </Tooltip>

        <p
          title={habit.name}
          className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink"
        >
          {habit.name}
        </p>

        <Tooltip label="Xoá thói quen">
          <button
            type="button"
            onClick={onRemove}
            aria-label="Xoá thói quen"
            className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-ink-faint opacity-0 transition-opacity hover:bg-surface-hover hover:text-ink group-hover:opacity-100"
          >
            <X size={12} />
          </button>
        </Tooltip>
      </div>

      <div className="mt-1.5 flex items-center justify-between pl-6.5">
        <div className="flex items-center gap-1">
          {last7Days(habit.done).map((d) => (
            <span
              key={d.iso}
              title={d.iso}
              className={cn(
                "rounded-full",
                d.isToday ? "h-2.5 w-2.5" : "h-2 w-2",
                d.done ? "bg-accent" : "bg-surface-hover",
              )}
            />
          ))}
        </div>

        {streak > 0 ? (
          <span className="flex items-center gap-0.5 rounded-full bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold text-ink-soft">
            <Flame size={11} className="text-amber-500" />
            <span className="tabular-nums">{streak} ngày</span>
          </span>
        ) : null}
      </div>
    </div>
  );
}
