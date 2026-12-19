import { Clock, Pin, X } from "lucide-react";
import { useState } from "react";
import { Tooltip } from "../../components/ui/tooltip";
import { faviconUrl } from "../../lib/url";

export type TileItem = {
  key: string;
  url: string;
  title: string;
  host: string;
  kind: "shortcut" | "recent";
  shortcutId?: string;
};

export function SiteTile({
  tile,
  onPin,
  onRemove,
}: {
  tile: TileItem;
  onPin?: () => void;
  onRemove: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const initial = (tile.title.trim()[0] || tile.host[0] || "?").toUpperCase();

  return (
    <div className="group relative aspect-square rounded-[var(--radius-inner)] bg-surface-sunken transition-colors hover:bg-surface-muted">
      <a
        href={tile.url}
        target="_blank"
        rel="noreferrer"
        title={`${tile.title} (${tile.host})`}
        className="flex h-full flex-col items-center justify-center gap-1 p-1.5 text-center"
      >
        <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-surface">
          {imgFailed ? (
            <span className="text-xs font-bold text-ink-soft">{initial}</span>
          ) : (
            <img
              src={faviconUrl(tile.url)}
              alt=""
              width={20}
              height={20}
              className="h-5 w-5 rounded"
              onError={() => setImgFailed(true)}
            />
          )}
          {tile.kind === "recent" ? (
            <span
              title="Trang gần đây"
              className="absolute -bottom-0.5 -right-0.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-surface text-ink-faint ring-1 ring-line"
            >
              <Clock size={8} />
            </span>
          ) : null}
        </span>

        <span className="w-full truncate text-[10px] font-medium leading-tight text-ink">
          {tile.title}
        </span>
      </a>

      <div className="absolute right-1 top-1 flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
        {onPin ? (
          <Tooltip label="Ghim thành shortcut">
            <button
              type="button"
              aria-label="Ghim thành shortcut"
              onClick={onPin}
              className="grid h-5 w-5 place-items-center rounded-full bg-surface/90 text-ink-faint hover:bg-surface hover:text-accent-ink"
            >
              <Pin size={10} />
            </button>
          </Tooltip>
        ) : null}
        <Tooltip
          label={tile.kind === "shortcut" ? "Xoá shortcut" : "Ẩn trang gần đây"}
        >
          <button
            type="button"
            aria-label={
              tile.kind === "shortcut" ? "Xoá shortcut" : "Ẩn trang gần đây"
            }
            onClick={onRemove}
            className="grid h-5 w-5 place-items-center rounded-full bg-surface/90 text-ink-faint hover:bg-surface hover:text-red-500"
          >
            <X size={11} />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
