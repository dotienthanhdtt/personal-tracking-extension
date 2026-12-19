import { Bookmark as BookmarkIcon, Plus, Settings2 } from "lucide-react";
import { useMemo, useState } from "react";
import { BentoCard } from "../../components/bento-card";
import { useConfirm } from "../../components/confirm-dialog";
import { IconButton } from "../../components/icon-button";
import { cn } from "../../lib/cn";
import { hostname } from "../../lib/url";
import { BookmarkDialog } from "./bookmark-dialog";
import { GroupManagerDialog } from "./group-manager-dialog";
import { SiteTile, type TileItem } from "./site-tile";
import { useBookmarks } from "./use-bookmarks";
import { useRecentSites } from "./use-recent-sites";

/**
 * Speed-dial tile grid combining recent browser pages (`chrome.history` /
 * `chrome.topSites`) with user-added shortcuts.
 */
export function BookmarkCard({ className }: { className?: string }) {
  const {
    bookmarks,
    groups,
    addGroup,
    addBookmark,
    removeBookmark,
    removeGroup,
    renameGroup,
  } = useBookmarks();
  const { recentSites, recentSupported, hideRecentHost } = useRecentSites(18);

  const [filter, setFilter] = useState<string>("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [groupMgrOpen, setGroupMgrOpen] = useState(false);
  const confirm = useConfirm();

  async function handleRemoveGroup(name: string) {
    const ok = await confirm({
      title: `Xoá nhóm "${name}"?`,
      message: 'Shortcut trong nhóm sẽ chuyển về "Không nhóm".',
      confirmLabel: "Xoá nhóm",
      danger: true,
    });
    if (!ok) return;
    removeGroup(name);
    if (filter === name) setFilter("");
  }

  const tiles = useMemo<TileItem[]>(() => {
    const pinnedHosts = new Set(
      bookmarks.map((b) => hostname(b.url).toLowerCase()),
    );

    const shortcutTiles: TileItem[] = bookmarks
      .filter((b) => !filter || filter === "__shortcuts" || b.group === filter)
      .map((b) => ({
        key: `sc-${b.id}`,
        url: b.url,
        title: b.title,
        host: hostname(b.url),
        kind: "shortcut",
        shortcutId: b.id,
      }));

    const recentTiles: TileItem[] =
      !filter || filter === "__recent"
        ? recentSites
            .filter((r) => !pinnedHosts.has(r.host))
            .map((r) => ({
              key: `rc-${r.host}`,
              url: r.url,
              title: r.title,
              host: r.host,
              kind: "recent",
            }))
        : [];

    if (filter === "__recent") return recentTiles;
    if (filter === "__shortcuts") return shortcutTiles;
    return [...shortcutTiles, ...recentTiles];
  }, [bookmarks, recentSites, filter]);

  return (
    <BentoCard
      icon={BookmarkIcon}
      title="Bookmark"
      scrollBody={false}
      className={className}
      action={
        <>
          <button
            type="button"
            onClick={() => setDialogOpen(true)}
            className="flex h-9 items-center gap-1.5 rounded-full bg-btn pl-3 pr-3.5 text-[13px] font-semibold text-btn-ink transition-colors hover:opacity-90"
          >
            <Plus size={16} />
            Shortcut
          </button>
          <IconButton
            aria-label="Quản lý nhóm"
            onClick={() => setGroupMgrOpen(true)}
          >
            <Settings2 size={18} />
          </IconButton>
        </>
      }
    >
      <div className="flex h-full flex-col">
        {recentSupported || groups.length > 0 ? (
          <div className="mb-2.5 flex gap-1.5 overflow-x-auto pb-0.5">
            <FilterChip active={!filter} onClick={() => setFilter("")}>
              Tất cả
            </FilterChip>
            {recentSupported ? (
              <>
                <FilterChip
                  active={filter === "__recent"}
                  onClick={() => setFilter("__recent")}
                >
                  Gần đây
                </FilterChip>
                <FilterChip
                  active={filter === "__shortcuts"}
                  onClick={() => setFilter("__shortcuts")}
                >
                  Shortcut
                </FilterChip>
              </>
            ) : null}
            {groups.map((g) => (
              <FilterChip
                key={g}
                active={filter === g}
                onClick={() => setFilter(g)}
              >
                {g}
              </FilterChip>
            ))}
          </div>
        ) : null}

        <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(66px,1fr))] gap-2">
            {tiles.map((tile) => (
              <SiteTile
                key={tile.key}
                tile={tile}
                onPin={
                  tile.kind === "recent"
                    ? () =>
                        addBookmark({
                          url: tile.url,
                          title: tile.title,
                          group: "",
                        })
                    : undefined
                }
                onRemove={() =>
                  tile.kind === "shortcut" && tile.shortcutId
                    ? removeBookmark(tile.shortcutId)
                    : hideRecentHost(tile.host)
                }
              />
            ))}

            <button
              type="button"
              onClick={() => setDialogOpen(true)}
              className="flex aspect-square flex-col items-center justify-center gap-1 rounded-[var(--radius-inner)] border border-dashed border-line p-1.5 text-ink-faint transition-colors hover:bg-surface-sunken hover:text-ink"
            >
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-surface-muted">
                <Plus size={15} />
              </span>
              <span className="w-full truncate text-[10px] font-medium">
                Thêm
              </span>
            </button>
          </div>
        </div>
      </div>

      <BookmarkDialog
        open={dialogOpen}
        groups={groups}
        recentSites={recentSites}
        onClose={() => setDialogOpen(false)}
        onSubmit={addBookmark}
      />

      <GroupManagerDialog
        open={groupMgrOpen}
        groups={groups}
        onClose={() => setGroupMgrOpen(false)}
        onAdd={addGroup}
        onRename={renameGroup}
        onRemove={handleRemoveGroup}
      />
    </BentoCard>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "shrink-0 rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
        active
          ? "bg-accent-strong text-white"
          : "bg-surface-muted text-ink-soft hover:bg-surface-hover",
      )}
    >
      {children}
    </button>
  );
}
