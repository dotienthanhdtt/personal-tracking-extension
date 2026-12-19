import { Pause, Play, RotateCcw, SkipForward, Timer } from "lucide-react";
import { Tooltip } from "../../components/ui/tooltip";
import { cn } from "../../lib/cn";
import { useDoubleCommand } from "../../lib/keyboard";
import { MacFocusPopover } from "./mac-focus-popover";
import { usePomodoro } from "./use-pomodoro";

/**
 * Compact two-column Pomodoro card:
 * - Left column: circular progress ring + phase & countdown timer
 * - Right column: preset selector + start/pause + skip/reset actions
 */
export function PomodoroCard({ className }: { className?: string }) {
  const p = usePomodoro();
  useDoubleCommand(p.toggle);
  const mm = String(Math.floor(p.secondsLeft / 60)).padStart(2, "0");
  const ss = String(p.secondsLeft % 60).padStart(2, "0");

  const radius = 37;
  const circ = 2 * Math.PI * radius;

  return (
    <section
      className={cn(
        "flex min-h-0 flex-col rounded-[var(--radius-card)] bg-surface",
        className,
      )}
    >
      <header className="flex h-12 shrink-0 items-center gap-2.5 px-3.5 pt-1">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[0.8rem] bg-surface-muted text-ink">
          <Timer size={16} strokeWidth={2} />
        </span>
        <h2 className="flex-1 truncate text-sm font-semibold tracking-tight text-ink">
          Pomodoro
        </h2>
        <MacFocusPopover
          config={p.macFocus}
          focusActive={p.running && p.phase === "focus" && p.macFocus.enabled}
          onUpdate={p.updateMacFocus}
        />
      </header>

      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 px-3.5 pb-3.5 pt-1">
        {/* Cột 1: Đồng hồ */}
        <div className="relative grid shrink-0 place-items-center">
          <svg width="86" height="86" className="-rotate-90">
            <circle
              cx="43"
              cy="43"
              r={radius}
              fill="none"
              strokeWidth="6"
              className="stroke-surface-muted"
            />
            <circle
              cx="43"
              cy="43"
              r={radius}
              fill="none"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={circ * (1 - p.progress)}
              className={cn(
                "transition-[stroke-dashoffset] duration-500",
                p.phase === "focus" ? "stroke-accent" : "stroke-sky-400",
              )}
            />
          </svg>
          <div className="absolute flex flex-col items-center">
            <span
              className={cn(
                "text-[9px] font-semibold uppercase tracking-wide",
                p.phase === "focus" ? "text-accent-ink" : "text-sky-600",
              )}
            >
              {p.phase === "focus" ? "Focus" : "Nghỉ"}
            </span>
            <span className="text-[17px] font-semibold tabular-nums leading-tight tracking-tight text-ink">
              {mm}:{ss}
            </span>
          </div>
        </div>

        {/* Cột 2: Các action */}
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="grid grid-cols-2 gap-1 rounded-full bg-surface-muted p-0.5">
            {p.presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                title={`Tập trung ${preset.focus} phút · Nghỉ ${preset.break} phút`}
                onClick={() => p.selectPreset(preset)}
                className={cn(
                  "h-6 truncate rounded-full px-1.5 text-[11px] font-medium tabular-nums transition-colors",
                  p.preset.id === preset.id
                    ? "bg-surface text-ink"
                    : "text-ink-soft hover:text-ink",
                )}
              >
                {preset.focus}/{preset.break}
              </button>
            ))}
          </div>

          <Tooltip label={p.running ? "Tạm dừng (Double ⌘)" : "Bắt đầu (Double ⌘)"}>
            <button
              type="button"
              onClick={p.toggle}
              className="flex h-8 w-full items-center justify-center gap-1.5 rounded-full bg-btn px-2.5 text-xs font-semibold text-btn-ink transition-colors hover:opacity-90"
            >
              {p.running ? <Pause size={13} /> : <Play size={13} />}
              <span className="truncate">
                {p.running ? "Tạm dừng" : "Bắt đầu"}
              </span>
            </button>
          </Tooltip>

          <div className="grid grid-cols-2 gap-1.5">
            <Tooltip label="Bỏ qua phiên">
              <button
                type="button"
                aria-label="Bỏ qua phiên"
                onClick={p.switchPhase}
                className="grid h-7 w-full place-items-center rounded-full bg-surface-muted text-ink-soft transition-colors hover:bg-surface-hover hover:text-ink"
              >
                <SkipForward size={13} />
              </button>
            </Tooltip>
            <Tooltip label="Đặt lại">
              <button
                type="button"
                aria-label="Đặt lại"
                onClick={p.reset}
                className="grid h-7 w-full place-items-center rounded-full bg-surface-muted text-ink-soft transition-colors hover:bg-surface-hover hover:text-ink"
              >
                <RotateCcw size={13} />
              </button>
            </Tooltip>
          </div>
        </div>
      </div>
    </section>
  );
}
