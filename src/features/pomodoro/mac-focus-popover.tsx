import { Download, Moon, Play } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../components/ui/popover";
import { Tooltip } from "../../components/ui/tooltip";
import { cn } from "../../lib/cn";
import {
  checkMacFocusHelper,
  runMacShortcut,
  type MacFocusConfig,
} from "../../lib/mac-focus";

type MacFocusPopoverProps = {
  config: MacFocusConfig;
  focusActive: boolean;
  onUpdate: (patch: Partial<MacFocusConfig>) => void;
};

/**
 * Compact header popover on PomodoroCard for the silent local Mac Focus helper.
 */
export function MacFocusPopover({
  config,
  focusActive,
  onUpdate,
}: MacFocusPopoverProps) {
  const [open, setOpen] = useState(false);
  const [helperOnline, setHelperOnline] = useState<boolean | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void checkMacFocusHelper().then((ok) => {
      if (!cancelled) setHelperOnline(ok);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip
        label={
          config.enabled
            ? `Mac Focus chạy ngầm (${config.shortcutName})`
            : "Mac Focus đang tắt"
        }
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Cài đặt Mac Focus"
            className={cn(
              "grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors",
              focusActive
                ? "bg-accent-strong text-white"
                : config.enabled
                  ? "bg-accent-soft text-accent-ink hover:opacity-90"
                  : "bg-surface-muted text-ink-faint hover:text-ink-soft",
            )}
          >
            <Moon size={14} />
          </button>
        </PopoverTrigger>
      </Tooltip>

      <PopoverContent align="end" className="w-64 space-y-3 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-ink">Mac Focus (Chạy ngầm)</p>
            <p className="flex items-center gap-1.5 text-[11px] text-ink-faint">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  helperOnline === null
                    ? "bg-zinc-400"
                    : helperOnline
                      ? "bg-emerald-500"
                      : "bg-amber-500",
                )}
              />
              {helperOnline === false
                ? "Chưa chạy (npm run focus:install)"
                : "Tự bật/tắt êm, không popup"}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={config.enabled}
            onClick={() => onUpdate({ enabled: !config.enabled })}
            className={cn(
              "relative h-5 w-9 shrink-0 rounded-full transition-colors",
              config.enabled ? "bg-accent-strong" : "bg-surface-hover",
            )}
          >
            <span
              className={cn(
                "block h-4 w-4 rounded-full bg-white transition-transform",
                config.enabled ? "translate-x-4.5" : "translate-x-0.5",
              )}
            />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            value={config.shortcutName}
            onChange={(e) => onUpdate({ shortcutName: e.target.value })}
            placeholder="focus"
            aria-label="Tên Shortcut trên Mac"
            className="min-w-0 flex-1 rounded-[0.6rem] bg-surface-muted px-2.5 py-1.5 text-xs text-ink outline-none focus:ring-1 focus:ring-accent"
          />
          <Tooltip label="Bật/tắt thử ngay">
            <button
              type="button"
              aria-label={`Chạy thử ${config.shortcutName}`}
              onClick={() => runMacShortcut(config.shortcutName, "toggle")}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-muted text-ink-soft transition-colors hover:bg-surface-hover hover:text-ink"
            >
              <Play size={12} />
            </button>
          </Tooltip>
        </div>

        <a
          href="/shortcuts/Focus.shortcut"
          download="Focus.shortcut"
          className="flex w-full items-center justify-center gap-1.5 rounded-full bg-surface-sunken px-3 py-1.5 text-[11px] font-medium text-ink ring-1 ring-line transition-colors hover:bg-surface-muted"
        >
          <Download size={12} />
          Tải phím tắt Focus.shortcut
        </a>
      </PopoverContent>
    </Popover>
  );
}
