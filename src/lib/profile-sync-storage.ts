import { createId } from "./id";
import { emitExternalStorageUpdate } from "./use-local-storage";

export const META_REV_KEY = "pt._sync_rev";
export const META_CLIENT_KEY = "pt._sync_client";
export const META_DIRTY_KEY = "pt._sync_dirty";
export const AUTO_SEEDED_KEY = "pt._auto_seeded";

export function isSyncableKey(key: string): boolean {
  return key.startsWith("pt.") && !key.startsWith("pt._");
}

export function readMeta(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeMeta(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage restriction errors.
  }
}

export function getClientId(): string {
  let id = readMeta(META_CLIENT_KEY);
  if (!id) {
    id = `${createId()}-${Math.random().toString(36).slice(2, 7)}`;
    writeMeta(META_CLIENT_KEY, id);
  }
  return id;
}

export function readDirtySet(): Set<string> {
  try {
    const raw = readMeta(META_DIRTY_KEY);
    const arr = raw ? (JSON.parse(raw) as string[]) : [];
    return new Set(Array.isArray(arr) ? arr.filter(isSyncableKey) : []);
  } catch {
    return new Set();
  }
}

export function saveDirtySet(set: Set<string>) {
  writeMeta(META_DIRTY_KEY, set.size > 0 ? JSON.stringify([...set]) : null);
}

export function collectLocalSyncEntries(): Record<string, string | null> {
  const entries: Record<string, string | null> = {};
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && isSyncableKey(k)) {
        entries[k] = window.localStorage.getItem(k);
      }
    }
  } catch {
    // Ignore storage iteration failures.
  }
  return entries;
}

export function applyRemoteEntries(
  entries: Record<string, string | null>,
  replaceMissing: boolean,
  skipKeys?: Set<string>,
) {
  const applied = new Set<string>();
  for (const [key, val] of Object.entries(entries)) {
    if (!isSyncableKey(key) || skipKeys?.has(key)) continue;
    applied.add(key);
    const cur = readMeta(key);
    if (cur === val) continue;
    writeMeta(key, val);
    emitExternalStorageUpdate(key, val);
  }
  if (replaceMissing) {
    for (const key of Object.keys(collectLocalSyncEntries())) {
      if (applied.has(key) || skipKeys?.has(key)) continue;
      writeMeta(key, null);
      emitExternalStorageUpdate(key, null);
    }
  }
}
