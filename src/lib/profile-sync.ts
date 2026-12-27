import { useSyncExternalStore } from "react";
import { MAC_FOCUS_HELPER_URL } from "./mac-focus";
import {
  applyRemoteEntries,
  AUTO_SEEDED_KEY,
  collectLocalSyncEntries,
  getClientId,
  isSyncableKey,
  META_REV_KEY,
  readDirtySet,
  readMeta,
  saveDirtySet,
  writeMeta,
} from "./profile-sync-storage";
import {
  SAME_TAB_STORAGE_EVENT,
  type SameTabSyncDetail,
} from "./use-local-storage";

export { AUTO_SEEDED_KEY, isSyncableKey };

export type ProfileSyncStatus = {
  initialCheckDone: boolean;
  connected: boolean;
  revision: number;
  syncing: boolean;
};

let status: ProfileSyncStatus = {
  initialCheckDone: false,
  connected: false,
  revision: Number(readMeta(META_REV_KEY) ?? 0) || 0,
  syncing: false,
};

const listeners = new Set<() => void>();
const pendingPatch = new Map<string, string | null>();
let flushTimer: number | null = null;
let started = false;
let bootstrapped = false;
let eventSource: EventSource | null = null;

function setStatus(patch: Partial<ProfileSyncStatus>) {
  status = { ...status, ...patch };
  for (const fn of listeners) fn();
}

async function postPatch(
  entries: Record<string, string | null>,
  timeoutMs = 2000,
): Promise<number | null> {
  if (Object.keys(entries).length === 0) return status.revision;
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${MAC_FOCUS_HELPER_URL}/sync/patch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId: getClientId(), entries }),
      keepalive: true,
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { revision?: number };
    if (typeof json.revision === "number") {
      writeMeta(META_REV_KEY, String(json.revision));
      setStatus({ connected: true, revision: json.revision });
      return json.revision;
    }
    return status.revision;
  } catch {
    setStatus({ connected: false });
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function flushPendingPatch() {
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (!bootstrapped || pendingPatch.size === 0) return;
  const batch = Object.fromEntries(pendingPatch.entries());
  pendingPatch.clear();

  const dirty = readDirtySet();
  for (const k of Object.keys(batch)) dirty.add(k);
  saveDirtySet(dirty);

  if ((await postPatch(batch)) !== null) {
    const remaining = readDirtySet();
    for (const k of Object.keys(batch)) remaining.delete(k);
    saveDirtySet(remaining);
  }
}

/** Reconcile local profile state with the local helper daemon. */
export async function syncWithLocalHelper(): Promise<boolean> {
  setStatus({ syncing: true });
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 1500);
  try {
    const res = await fetch(`${MAC_FOCUS_HELPER_URL}/sync/state`, {
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error("Helper unreachable");
    const server = (await res.json()) as {
      revision: number;
      keys: Record<string, string | null>;
    };
    const localRevRaw = readMeta(META_REV_KEY);
    const autoSeeded = readMeta(AUTO_SEEDED_KEY) === "1";
    const dirty = readDirtySet();

    if (server.revision === 0) {
      if (!autoSeeded) {
        const snapshot = collectLocalSyncEntries();
        if (Object.keys(snapshot).length > 0) await postPatch(snapshot);
      }
      setStatus({ connected: true, revision: status.revision });
    } else if (localRevRaw === null) {
      if (!autoSeeded && readMeta("pt.welcomed") === "true") {
        void fetch(`${MAC_FOCUS_HELPER_URL}/sync/backup`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientId: getClientId(),
            entries: collectLocalSyncEntries(),
          }),
        }).catch(() => {});
      }
      writeMeta(AUTO_SEEDED_KEY, null);
      saveDirtySet(new Set());
      pendingPatch.clear();
      applyRemoteEntries(server.keys, true);
      writeMeta(META_REV_KEY, String(server.revision));
      setStatus({ connected: true, revision: server.revision });
    } else {
      writeMeta(AUTO_SEEDED_KEY, null);
      applyRemoteEntries(server.keys, true, dirty);
      writeMeta(META_REV_KEY, String(server.revision));
      setStatus({ connected: true, revision: server.revision });
      if (dirty.size > 0) {
        const dirtyPayload: Record<string, string | null> = {};
        for (const k of dirty) dirtyPayload[k] = readMeta(k);
        if ((await postPatch(dirtyPayload)) !== null) saveDirtySet(new Set());
      }
    }
    bootstrapped = true;
    connectEventStream();
    void flushPendingPatch();
    return true;
  } catch {
    bootstrapped = true;
    setStatus({ connected: false });
    return false;
  } finally {
    window.clearTimeout(timer);
    setStatus({ initialCheckDone: true, syncing: false });
  }
}

function connectEventStream() {
  if (eventSource || typeof EventSource === "undefined") return;
  const es = new EventSource(`${MAC_FOCUS_HELPER_URL}/sync/events`);
  eventSource = es;
  es.addEventListener("hello", () => setStatus({ connected: true }));
  es.addEventListener("patch", (ev) => {
    try {
      const data = JSON.parse((ev as MessageEvent).data) as {
        revision: number;
        clientId: string;
        entries: Record<string, string | null>;
      };
      writeMeta(AUTO_SEEDED_KEY, null);
      if (data.clientId !== getClientId()) applyRemoteEntries(data.entries, false);
      writeMeta(META_REV_KEY, String(data.revision));
      setStatus({ connected: true, revision: data.revision });
    } catch {
      // Ignore malformed SSE frames.
    }
  });
  es.onerror = () => {
    setStatus({ connected: false });
    es.close();
    eventSource = null;
  };
}

/** Flush an explicit multi-key batch (e.g. Clear Data / Create Sample) before page reload. */
export async function pushImmediateSyncPatch(
  entries: Record<string, string | null>,
) {
  writeMeta(AUTO_SEEDED_KEY, null);
  const dirty = readDirtySet();
  for (const k of Object.keys(entries)) if (isSyncableKey(k)) dirty.add(k);
  saveDirtySet(dirty);
  if ((await postPatch(entries, 1200)) !== null) saveDirtySet(new Set());
}

/** Start cross-profile local sync listeners once per tab. */
export function initProfileSync() {
  if (started || typeof window === "undefined") return;
  started = true;

  window.addEventListener(SAME_TAB_STORAGE_EVENT, (ev) => {
    const detail = (ev as CustomEvent<SameTabSyncDetail>).detail;
    if (!detail || detail.source === "remote" || !isSyncableKey(detail.key)) return;
    const wasAutoSeeded = readMeta(AUTO_SEEDED_KEY) === "1";
    writeMeta(AUTO_SEEDED_KEY, null);
    if (wasAutoSeeded && status.revision === 0) {
      for (const [k, v] of Object.entries(collectLocalSyncEntries())) pendingPatch.set(k, v);
    } else {
      pendingPatch.set(detail.key, detail.newValue);
    }
    if (flushTimer !== null) window.clearTimeout(flushTimer);
    flushTimer = window.setTimeout(() => void flushPendingPatch(), 40);
  });

  window.addEventListener("pagehide", () => void flushPendingPatch());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void flushPendingPatch();
    else void syncWithLocalHelper();
  });
  window.addEventListener("focus", () => {
    if (!status.connected) void syncWithLocalHelper();
  });

  void syncWithLocalHelper();
}

export function useProfileSyncStatus(): ProfileSyncStatus {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => status,
  );
}
