import { useCallback, useEffect, useState } from "react";
import { useLocalStorage } from "../../lib/use-local-storage";
import { hostname, tidyTitle, titleFromUrl } from "../../lib/url";

export type RecentSite = {
  url: string;
  title: string;
  host: string;
  lastVisitTime: number;
};

type ChromeHistoryItem = {
  url?: string;
  title?: string;
  lastVisitTime?: number;
};

type ChromeTopSite = {
  url: string;
  title: string;
};

type ChromeBrowserApis = {
  history?: {
    search: (
      query: { text: string; maxResults?: number; startTime?: number },
      callback: (results: ChromeHistoryItem[]) => void,
    ) => void;
    onVisited?: {
      addListener: (cb: () => void) => void;
      removeListener: (cb: () => void) => void;
    };
  };
  topSites?: {
    get: (callback: (sites: ChromeTopSite[]) => void) => void;
  };
};

function getBrowserApis(): ChromeBrowserApis | undefined {
  return (globalThis as unknown as { chrome?: ChromeBrowserApis }).chrome;
}

function isBrowsableHttpUrl(raw?: string): raw is string {
  if (!raw || !/^https?:\/\//i.test(raw)) return false;
  try {
    const u = new URL(raw);
    if (u.hostname === "127.0.0.1" && u.port === "47831") return false;
    return Boolean(u.hostname);
  } catch {
    return false;
  }
}

/**
 * Reads recently visited pages from Microsoft Edge / Chrome (`chrome.history`
 * with `chrome.topSites` fallback), deduplicated by domain, with per-host hide.
 */
export function useRecentSites(limit = 16) {
  const [sites, setSites] = useState<RecentSite[]>([]);
  const [hiddenHosts, setHiddenHosts] = useLocalStorage<string[]>(
    "pt.hidden-recent-hosts",
    [],
  );

  const apis = getBrowserApis();
  const supported = Boolean(apis?.history?.search || apis?.topSites?.get);

  const refresh = useCallback(() => {
    const browser = getBrowserApis();
    if (!browser) return;

    const collect = (items: ChromeHistoryItem[]) => {
      const sorted = [...items].sort(
        (a, b) => (b.lastVisitTime ?? 0) - (a.lastVisitTime ?? 0),
      );
      const seen = new Set<string>();
      const deduped: RecentSite[] = [];

      for (const item of sorted) {
        if (!isBrowsableHttpUrl(item.url)) continue;
        const host = hostname(item.url).toLowerCase();
        if (!host || seen.has(host)) continue;
        seen.add(host);
        const cleanTitle = item.title?.trim()
          ? tidyTitle(item.title)
          : titleFromUrl(item.url);
        deduped.push({
          url: item.url,
          title: cleanTitle || titleFromUrl(item.url),
          host,
          lastVisitTime: item.lastVisitTime ?? 0,
        });
        if (deduped.length >= limit * 2) break;
      }
      setSites(deduped);
    };

    if (browser.history?.search) {
      browser.history.search(
        {
          text: "",
          maxResults: 80,
          startTime: Date.now() - 30 * 24 * 60 * 60 * 1000,
        },
        (historyItems) => {
          if (historyItems && historyItems.length > 0) {
            collect(historyItems);
          } else if (browser.topSites?.get) {
            browser.topSites.get((top) => collect(top ?? []));
          }
        },
      );
      return;
    }

    if (browser.topSites?.get) {
      browser.topSites.get((top) => collect(top ?? []));
    }
  }, [limit]);

  useEffect(() => {
    if (!supported) return;
    refresh();
    const browser = getBrowserApis();
    const onVisible = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    browser?.history?.onVisited?.addListener(refresh);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      browser?.history?.onVisited?.removeListener(refresh);
    };
  }, [supported, refresh]);

  const visibleRecent = sites
    .filter((s) => !hiddenHosts.includes(s.host))
    .slice(0, limit);

  function hideHost(host: string) {
    const clean = host.toLowerCase();
    setHiddenHosts((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
  }

  return {
    recentSites: visibleRecent,
    recentSupported: supported,
    hideRecentHost: hideHost,
  };
}
