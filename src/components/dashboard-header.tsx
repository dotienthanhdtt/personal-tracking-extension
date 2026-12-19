import { LayoutDashboard, Settings as SettingsIcon } from "lucide-react";
import { Tooltip } from "./ui/tooltip";

type DashboardHeaderProps = {
  title: string;
  onOpenSettings: () => void;
};

/**
 * Compact board title + Settings trigger card placed at the top of the right
 * (Pomodoro) column so the main Kanban & bottom cards get full viewport height.
 */
export function DashboardHeader({
  title,
  onOpenSettings,
}: DashboardHeaderProps) {
  return (
    <header className="flex h-13 shrink-0 items-center gap-2.5 rounded-[var(--radius-card)] bg-surface px-3.5">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[0.8rem] bg-surface-muted text-ink">
        <LayoutDashboard size={16} strokeWidth={2} />
      </span>
      <h1
        title={title}
        className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight text-ink"
      >
        {title}
      </h1>
      <Tooltip label="Cài đặt">
        <button
          type="button"
          aria-label="Cài đặt"
          onClick={onOpenSettings}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-muted text-ink-soft transition-colors hover:bg-surface-hover hover:text-ink"
        >
          <SettingsIcon size={15} />
        </button>
      </Tooltip>
    </header>
  );
}
