import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { Tooltip } from "../../components/ui/tooltip";
import { cn } from "../../lib/cn";
import { useDoubleCommand } from "../../lib/keyboard";
import { MacFocusPopover } from "./mac-focus-popover";
import { usePomodoro } from "./use-pomodoro";

/**
 * Compact two-column Focus timer card (fit-tested at 236px right-column width):
 * - Header: icon + title + reset button + macOS Focus toggle
 * - Left column: circular progress ring with adaptive font sizing for 3-digit minutes
 * - Right column: 3x2 minute preset grid (10/30/60/120/180/240) + Start/Pause CTA
 */
export function PomodoroCard({ className }: { className?: string }) {
  const p = usePomodoro();
  useDoubleCommand(p.toggle);

  const mins = Math.floor(p.secondsLeft / 60);
  const mm = String(mins).padStart(2, "0");
  const ss = String(p.secondsLeft % 60).padStart(2, "0");
  const isLongDigits = mm.length >= 3;
  const canReset = p.running || p.secondsLeft !== p.total;

  const radius = 37;
  const circ = 2 * Math.PI * radius;

  return (
    <section
      className={cn(
        "flex min-h-0 flex-col rounded-[var(--radius-card)] bg-surface",
        className,
      )}
    >
      <header className="flex h-12 shrink-0 items-center gap-2 px-3.5 pt-1">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[0.8rem] bg-surface-muted text-ink">
          <Timer size={16} strokeWidth={2} />
        </span>
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight text-ink">
          Pomodoro
        </h2>
        <div className="flex shrink-0 items-center gap-1.5">
          <Tooltip label="Đặt lại đồng hồ">
            <button
              type="button"
              aria-label="Đặt lại"
              disabled={!canReset}
              onClick={p.reset}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-muted text-ink-soft transition-colors hover:bg-surface-hover hover:text-ink disabled:cursor-default disabled:opacity-40"
            >
              <RotateCcw size={13} />
            </button>
          </Tooltip>
          <MacFocusPopover
            config={p.macFocus}
            focusActive={p.running && p.macFocus.enabled}
            onUpdate={p.updateMacFocus}
          />
        </div>
      </header>

      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2.5 px-3.5 pb-3.5 pt-1">
        {/* Cột 1: Đồng hồ vòng tròn (tự thu chữ khi >= 100 phút để không chạm viền) */}
        <div className="relative grid shrink-0 place-items-center">
          <svg width="86" height="86" className="-rotate-90">
            <circle
              cx="43"
              cy="43"
              r={radius}
              fill="none"
              strokeWidth="5.5"
              className="stroke-surface-muted"
            />
            <circle
              cx="43"
              cy="43"
              r={radius}
              fill="none"
              strokeWidth="5.5"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={circ * (1 - p.progress)}
              className="stroke-accent transition-[stroke-dashoffset] duration-500"
            />
          </svg>
          <div className="absolute inset-2 flex flex-col items-center justify-center text-center">
            <span className="text-[9px] font-semibold uppercase tracking-wide text-accent-ink">
              Focus
            </span>
            <span
              className={cn(
                "mt-0.5 font-semibold tabular-nums leading-none tracking-tight text-ink",
                isLongDigits ? "text-[13.5px]" : "text-[16px]",
              )}
            >
              {mm}:{ss}
            </span>
          </div>
        </div>

        {/* Cột 2: Lưới 3x2 preset phút (10 · 30 · 60 / 120 · 180 · 240) + Nút Bắt đầu */}
        <div className="flex min-w-0 flex-col gap-1.5">
          <div
            role="radiogroup"
            aria-label="Thời lượng tập trung (phút)"
            className="grid grid-cols-3 gap-0.5 rounded-[0.8rem] bg-surface-muted p-0.5"
          >
            {p.presets.map((preset) => {
              const active = p.preset.id === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  title={`Tập trung ${preset.focus} phút`}
                  onClick={() => p.selectPreset(preset)}
                  className={cn(
                    "h-6 rounded-[0.6rem] px-1 text-[11px] font-semibold tabular-nums transition-colors",
                    active
                      ? "bg-surface text-ink"
                      : "text-ink-soft hover:text-ink",
                  )}
                >
                  {preset.focus}
                </button>
              );
            })}
          </div>

          <Tooltip label={p.running ? "Tạm dừng (Double ⌘)" : "Bắt đầu (Double ⌘)"}>
            <button
              type="button"
              onClick={p.toggle}
              className="flex h-8 w-full items-center justify-center gap-1.5 rounded-full bg-btn px-2.5 text-xs font-semibold text-btn-ink transition-colors hover:opacity-90"
            >
              {p.running ? (
                <Pause size={13} className="shrink-0" />
              ) : (
                <Play size={13} className="shrink-0" />
              )}
              <span className="truncate">
                {p.running ? "Tạm dừng" : "Bắt đầu"}
              </span>
            </button>
          </Tooltip>
        </div>
      </div>
    </section>
  );
}
