import { hostname, tidyTitle, titleFromUrl } from "../../lib/url";
import type { RecentSite } from "./use-recent-sites";

export type UrlSuggestion = {
  url: string;
  title: string;
  host: string;
};

/** Built-in popular sites so autocomplete works instantly offline & on web dev. */
const POPULAR_SITES: Array<[string, string]> = [
  ["https://github.com", "GitHub"],
  ["https://mail.google.com", "Gmail"],
  ["https://calendar.google.com", "Google Lịch"],
  ["https://drive.google.com", "Google Drive"],
  ["https://docs.google.com", "Google Docs"],
  ["https://sheets.google.com", "Google Sheets"],
  ["https://meet.google.com", "Google Meet"],
  ["https://translate.google.com", "Google Dịch"],
  ["https://www.google.com/maps", "Google Maps"],
  ["https://www.youtube.com", "YouTube"],
  ["https://chatgpt.com", "ChatGPT"],
  ["https://claude.ai", "Claude"],
  ["https://gemini.google.com", "Gemini"],
  ["https://www.figma.com", "Figma"],
  ["https://www.notion.so", "Notion"],
  ["https://linear.app", "Linear"],
  ["https://app.slack.com", "Slack"],
  ["https://discord.com/app", "Discord"],
  ["https://chat.zalo.me", "Zalo Web"],
  ["https://www.facebook.com", "Facebook"],
  ["https://www.messenger.com", "Messenger"],
  ["https://x.com", "X"],
  ["https://www.linkedin.com", "LinkedIn"],
  ["https://www.reddit.com", "Reddit"],
  ["https://vercel.com", "Vercel"],
  ["https://railway.com", "Railway"],
  ["https://supabase.com", "Supabase"],
  ["https://dash.cloudflare.com", "Cloudflare"],
  ["https://open.spotify.com", "Spotify"],
  ["https://www.netflix.com", "Netflix"],
  ["https://vnexpress.net", "VnExpress"],
  ["https://tuoitre.vn", "Tuổi Trẻ"],
  ["https://shopee.vn", "Shopee"],
];

const CATALOG: UrlSuggestion[] = POPULAR_SITES.map(([url, title]) => ({
  url,
  title,
  host: hostname(url).toLowerCase(),
}));

type ChromeHistoryApi = {
  history?: {
    search: (
      q: { text: string; maxResults?: number },
      cb: (items: Array<{ url?: string; title?: string }>) => void,
    ) => void;
  };
};

/** Exact domain lookup for instant 0ms title auto-fill when typing a known URL. */
export function findKnownTitle(rawUrl: string): string {
  const host = hostname(rawUrl).toLowerCase();
  if (!host) return "";
  return CATALOG.find((s) => s.host === host)?.title ?? "";
}

/** Merge recent browser sites + live history search + popular catalog for `query`. */
export function queryBrowserHistory(
  query: string,
  callback: (items: UrlSuggestion[]) => void,
): void {
  const api = (globalThis as unknown as { chrome?: ChromeHistoryApi }).chrome;
  if (!api?.history?.search || !query.trim()) {
    callback([]);
    return;
  }
  api.history.search({ text: query.trim(), maxResults: 12 }, (results) => {
    const out: UrlSuggestion[] = [];
    const seen = new Set<string>();
    for (const item of results ?? []) {
      if (!item.url || !/^https?:\/\//i.test(item.url)) continue;
      const host = hostname(item.url).toLowerCase();
      if (!host || seen.has(host)) continue;
      seen.add(host);
      out.push({
        url: item.url,
        title: item.title?.trim() ? tidyTitle(item.title) : titleFromUrl(item.url),
        host,
      });
    }
    callback(out);
  });
}

export function buildSuggestions(
  rawQuery: string,
  recentSites: RecentSite[],
  historyMatches: UrlSuggestion[],
  limit = 6,
): UrlSuggestion[] {
  const q = rawQuery
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "");

  const pool: UrlSuggestion[] = [
    ...historyMatches,
    ...recentSites.map((r) => ({ url: r.url, title: r.title, host: r.host })),
    ...CATALOG,
  ];

  const seen = new Set<string>();
  const scored: Array<{ item: UrlSuggestion; score: number }> = [];

  for (const item of pool) {
    if (seen.has(item.host)) continue;
    seen.add(item.host);

    if (!q) {
      scored.push({ item, score: 1 });
      continue;
    }

    const titleLower = item.title.toLowerCase();
    const urlLower = item.url.toLowerCase();
    if (item.host.startsWith(q)) scored.push({ item, score: 100 });
    else if (titleLower.startsWith(q)) scored.push({ item, score: 90 });
    else if (item.host.includes(q)) scored.push({ item, score: 75 });
    else if (titleLower.includes(q)) scored.push({ item, score: 65 });
    else if (urlLower.includes(q)) scored.push({ item, score: 50 });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.item);
}
