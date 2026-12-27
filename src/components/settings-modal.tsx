import { Monitor, Moon, RefreshCw, Sparkles, Sun, Trash2 } from "lucide-react";
import { useState } from "react";
import { cn } from "../lib/cn";
import {
  syncWithLocalHelper,
  useProfileSyncStatus,
} from "../lib/profile-sync";
import { clearData, createSampleData } from "../lib/sample-data";
import type { Settings } from "../lib/settings";
import { AppearanceControls } from "./appearance-controls";
import { useConfirm } from "./confirm-dialog";
import { FieldLabel, TextField } from "./form-controls";
import { Modal } from "./modal";

type SettingsModalProps = {
  open: boolean;
  settings: Settings;
  onClose: () => void;
  onUpdate: (patch: Partial<Settings>) => void;
};

export function SettingsModal({
  open,
  settings,
  onClose,
  onUpdate,
}: SettingsModalProps) {
  const confirm = useConfirm();
  // While a native colour picker is open, fade the dialog so the change is
  // visible live on the dashboard behind it.
  const [peek, setPeek] = useState(false);
  const syncStatus = useProfileSyncStatus();

  async function handleClear() {
    if (
      await confirm({
        title: "Xoá toàn bộ dữ liệu?",
        message:
          "Tất cả task, ghi chú, bookmark sẽ bị xoá trên mọi profile đang đồng bộ. Cài đặt giao diện được giữ lại.",
        confirmLabel: "Xoá data",
        danger: true,
      })
    ) {
      await clearData();
    }
  }

  async function handleSeed() {
    if (
      await confirm({
        title: "Tạo dữ liệu mẫu?",
        message:
          "Thao tác này ghi đè toàn bộ task, ghi chú, bookmark hiện có bằng bộ dữ liệu mẫu.",
        confirmLabel: "Tạo data mẫu",
      })
    ) {
      await createSampleData();
    }
  }

  return (
    <Modal open={open} title="Cài đặt" onClose={onClose} peek={peek}>
      <div className="space-y-5">
        <div>
          <FieldLabel>Tên board</FieldLabel>
          <TextField
            value={settings.boardTitle}
            placeholder="Tên dashboard của bạn"
            onChange={(e) => onUpdate({ boardTitle: e.target.value })}
          />
        </div>

        <div>
          <FieldLabel>Đồng bộ đa Profile</FieldLabel>
          <div className="flex items-center justify-between gap-2 rounded-[var(--radius-inner)] bg-surface-muted px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-xs font-semibold text-ink">
                <span
                  className={cn(
                    "h-2 w-2 shrink-0 rounded-full",
                    syncStatus.connected ? "bg-emerald-500" : "bg-amber-500",
                  )}
                />
                {syncStatus.connected
                  ? `Đang đồng bộ thời gian thực (v${syncStatus.revision})`
                  : "Chưa kết nối Local Helper"}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-ink-faint">
                {syncStatus.connected
                  ? "Tự động đồng bộ giữa mọi profile Chrome / Edge trên máy"
                  : "Chạy npm run focus:install để bật đồng bộ tự động cùng macOS"}
              </p>
            </div>
            <button
              type="button"
              aria-label="Đồng bộ ngay"
              disabled={syncStatus.syncing}
              onClick={() => void syncWithLocalHelper()}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface text-ink-soft ring-1 ring-line transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-50"
            >
              <RefreshCw
                size={14}
                className={cn(syncStatus.syncing && "animate-spin")}
              />
            </button>
          </div>
        </div>

        <div>
          <FieldLabel>Giao diện</FieldLabel>
          <div className="grid grid-cols-3 gap-2">
            <ThemeOption
              active={settings.theme === "light"}
              icon={<Sun size={16} />}
              label="Sáng"
              onClick={() => onUpdate({ theme: "light" })}
            />
            <ThemeOption
              active={settings.theme === "dark"}
              icon={<Moon size={16} />}
              label="Tối"
              onClick={() => onUpdate({ theme: "dark" })}
            />
            <ThemeOption
              active={settings.theme === "system"}
              icon={<Monitor size={16} />}
              label="Hệ thống"
              onClick={() => onUpdate({ theme: "system" })}
            />
          </div>
        </div>

        <AppearanceControls
          settings={settings}
          onUpdate={onUpdate}
          onPreview={setPeek}
        />

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={handleClear}
            className="flex items-center justify-center gap-2 rounded-full bg-red-50 py-2.5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-100 dark:bg-red-500/15 dark:text-red-300"
          >
            <Trash2 size={16} />
            Xoá toàn bộ
          </button>
          <button
            type="button"
            onClick={handleSeed}
            className="flex items-center justify-center gap-2 rounded-full bg-surface-muted py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-surface-hover"
          >
            <Sparkles size={16} />
            Tạo data mẫu
          </button>
        </div>
      </div>
    </Modal>
  );
}

function ThemeOption({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex h-11 items-center justify-center gap-2 rounded-full text-sm font-medium transition-colors",
        active
          ? "bg-accent-strong text-white"
          : "bg-surface-muted text-ink-soft hover:bg-surface-hover",
      )}
    >
      {icon}
      {label}
    </button>
  );
}
