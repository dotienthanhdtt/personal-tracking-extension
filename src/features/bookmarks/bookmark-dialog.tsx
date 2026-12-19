import { Loader2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { FieldLabel, TextField } from "../../components/form-controls";
import { Modal } from "../../components/modal";
import { cn } from "../../lib/cn";
import { fetchPageTitle } from "../../lib/fetch-title";
import { isSubmitEnter } from "../../lib/keyboard";
import {
  faviconUrl,
  normalizeUrl,
  tidyTitle,
  titleFromUrl,
} from "../../lib/url";
import { GroupPicker } from "./group-picker";
import {
  buildSuggestions,
  findKnownTitle,
  queryBrowserHistory,
  type UrlSuggestion,
} from "./url-suggestions";
import type { BookmarkDraft } from "./use-bookmarks";
import type { RecentSite } from "./use-recent-sites";

type BookmarkDialogProps = {
  open: boolean;
  groups: string[];
  recentSites: RecentSite[];
  onClose: () => void;
  onSubmit: (draft: BookmarkDraft) => void;
};

const EMPTY: BookmarkDraft = { url: "", title: "", group: "" };

export function BookmarkDialog({
  open,
  groups,
  recentSites,
  onClose,
  onSubmit,
}: BookmarkDialogProps) {
  const [draft, setDraft] = useState<BookmarkDraft>(EMPTY);
  const [loadingTitle, setLoadingTitle] = useState(false);
  const [showSuggest, setShowSuggest] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [historyMatches, setHistoryMatches] = useState<UrlSuggestion[]>([]);
  const titleEdited = useRef(false);

  useEffect(() => {
    if (open) {
      setDraft(EMPTY);
      titleEdited.current = false;
      setLoadingTitle(false);
      setShowSuggest(true);
      setActiveIdx(0);
      setHistoryMatches([]);
    }
  }, [open]);

  // Query live browser history in Extension mode as the user types.
  useEffect(() => {
    if (!open || !draft.url.trim()) {
      setHistoryMatches([]);
      return;
    }
    const timer = window.setTimeout(() => {
      queryBrowserHistory(draft.url, setHistoryMatches);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [draft.url, open]);

  const suggestions = useMemo(
    () => buildSuggestions(draft.url, recentSites, historyMatches, 5),
    [draft.url, recentSites, historyMatches],
  );

  // Hide dropdown once URL already matches the single suggestion identically.
  const visibleSuggestions = useMemo(() => {
    if (!showSuggest || suggestions.length === 0) return [];
    const norm = normalizeUrl(draft.url).replace(/\/$/, "").toLowerCase();
    if (
      suggestions.length === 1 &&
      suggestions[0].url.replace(/\/$/, "").toLowerCase() === norm
    ) {
      return [];
    }
    return suggestions;
  }, [showSuggest, suggestions, draft.url]);

  // Instant + remote auto-fill of Title whenever URL changes (unless user edited Title).
  useEffect(() => {
    const raw = draft.url.trim();
    if (!open || !raw || titleEdited.current) return;

    const url = normalizeUrl(raw);
    const known =
      findKnownTitle(url) ||
      recentSites.find(
        (r) => r.url.replace(/\/$/, "") === url.replace(/\/$/, ""),
      )?.title;

    if (known) {
      setDraft((d) => (d.title === known ? d : { ...d, title: known }));
      return;
    }

    if (!/\.\w{2,}/.test(raw)) return;

    // Immediate readable fallback from domain while fetching the real <title>.
    const fallback = titleFromUrl(url);
    setDraft((d) => ({ ...d, title: fallback }));

    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoadingTitle(true);
      const fetched = await fetchPageTitle(url, ctrl.signal);
      setLoadingTitle(false);
      if (fetched && !titleEdited.current) {
        setDraft((d) => ({ ...d, title: tidyTitle(fetched) }));
      }
    }, 500);
    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [draft.url, open, recentSites]);

  function applySuggestion(s: UrlSuggestion) {
    setDraft((d) => ({
      ...d,
      url: s.url,
      title: titleEdited.current && d.title.trim() ? d.title : s.title,
    }));
    setShowSuggest(false);
  }

  function submit() {
    if (!draft.url.trim()) return;
    onSubmit(draft);
    onClose();
  }

  return (
    <Modal open={open} title="Thêm shortcut" onClose={onClose}>
      <div className="space-y-4">
        <div className="relative">
          <FieldLabel>Đường dẫn</FieldLabel>
          <TextField
            autoFocus
            placeholder="Nhập tên trang hoặc link (vd: github, figma...)"
            value={draft.url}
            onFocus={() => setShowSuggest(true)}
            onBlur={() => window.setTimeout(() => setShowSuggest(false), 150)}
            onChange={(e) => {
              setDraft((d) => ({ ...d, url: e.target.value }));
              setShowSuggest(true);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (visibleSuggestions.length > 0) {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActiveIdx((i) => (i + 1) % visibleSuggestions.length);
                  return;
                }
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActiveIdx(
                    (i) =>
                      (i - 1 + visibleSuggestions.length) %
                      visibleSuggestions.length,
                  );
                  return;
                }
                if (
                  e.key === "Tab" ||
                  (isSubmitEnter(e) && !/\.\w{2,}/.test(draft.url.trim()))
                ) {
                  e.preventDefault();
                  applySuggestion(visibleSuggestions[activeIdx] ?? visibleSuggestions[0]);
                  return;
                }
              }
              if (isSubmitEnter(e)) submit();
            }}
          />

          {visibleSuggestions.length > 0 ? (
            <div className="mt-1.5 overflow-hidden rounded-[var(--radius-inner)] bg-surface-sunken p-1 ring-1 ring-line">
              {visibleSuggestions.map((s, idx) => (
                <button
                  key={s.host}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applySuggestion(s)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-[0.7rem] px-2.5 py-1.5 text-left transition-colors",
                    idx === activeIdx
                      ? "bg-accent-soft text-accent-ink"
                      : "text-ink hover:bg-surface-muted",
                  )}
                >
                  <img
                    src={faviconUrl(s.url)}
                    alt=""
                    width={16}
                    height={16}
                    className="h-4 w-4 shrink-0 rounded"
                    onError={(e) => {
                      e.currentTarget.style.visibility = "hidden";
                    }}
                  />
                  <span className="min-w-0 flex-1 truncate text-xs font-medium">
                    {s.title}
                  </span>
                  <span className="shrink-0 text-[11px] text-ink-faint">
                    {s.host}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <FieldLabel>Tiêu đề</FieldLabel>
            {loadingTitle ? (
              <span className="mb-1.5 flex items-center gap-1 text-xs text-ink-faint">
                <Loader2 size={12} className="animate-spin" />
                Đang lấy tiêu đề
              </span>
            ) : null}
          </div>
          <TextField
            placeholder="Tự động điền theo link"
            value={draft.title}
            onChange={(e) => {
              titleEdited.current = Boolean(e.target.value.trim());
              setDraft((d) => ({ ...d, title: e.target.value }));
            }}
            onKeyDown={(e) => isSubmitEnter(e) && submit()}
          />
        </div>

        <div>
          <FieldLabel>Nhóm</FieldLabel>
          <GroupPicker
            groups={groups}
            value={draft.group}
            onChange={(group) => setDraft((d) => ({ ...d, group }))}
          />
        </div>

        <button
          type="button"
          onClick={submit}
          className="w-full rounded-full bg-btn py-2.5 text-sm font-semibold text-btn-ink transition-colors hover:opacity-90"
        >
          Thêm shortcut
        </button>
      </div>
    </Modal>
  );
}
