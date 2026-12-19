import { useCallbackRef } from "./use-callback-ref";
import { useEffect, useRef, useState } from "react";

/** Fired when a write fails because localStorage is full; UI shows a warning. */
export const STORAGE_FULL_EVENT = "pt:storage-full";
const SAME_TAB_STORAGE_EVENT = "pt:local-storage-sync";

type SameTabSyncDetail = { key: string; newValue: string };

/**
 * Set just before the app wipes storage and reloads. A debounced field (e.g.
 * the note) flushes its in-memory value on `pagehide`/unmount; without this
 * guard that flush would re-write the value right after we removed it, so
 * "clear data" or "seed sample" would leave the old note behind.
 */
let persistSuspended = false;
export function suspendPersistence() {
  persistSuspended = true;
}

type Options = {
  /** Delay writes by N ms (coalesces rapid changes, e.g. typing a note). */
  debounce?: number;
};

/**
 * Persist a piece of React state in localStorage so every tracker keeps its
 * data across reloads. Reads lazily on mount, writes on change. Pass
 * `{ debounce }` for high-frequency state (free text) to avoid re-serializing
 * on every keystroke; pending writes are flushed before the tab goes away.
 */
export function useLocalStorage<T>(
  key: string,
  initialValue: T,
  options?: Options,
) {
  const initialRef = useRef(initialValue);
  const lastSavedRef = useRef<string | null>(readRaw(key));
  const [value, setValue] = useState<T>(() =>
    parseRaw(lastSavedRef.current, initialValue),
  );
  const debounceMs = options?.debounce ?? 0;
  const valueRef = useRef(value);
  valueRef.current = value;

  const persist = useCallbackRef((next: T) => {
    if (persistSuspended) return;
    let serialized: string;
    try {
      serialized = JSON.stringify(next);
    } catch {
      return;
    }
    if (serialized === lastSavedRef.current) return;
    try {
      window.localStorage.setItem(key, serialized);
      lastSavedRef.current = serialized;
      window.dispatchEvent(
        new CustomEvent<SameTabSyncDetail>(SAME_TAB_STORAGE_EVENT, {
          detail: { key, newValue: serialized },
        }),
      );
    } catch (e) {
      // Quota exceeded or storage unavailable — keep state in memory only and
      // warn the user instead of failing silently (which loses data on reload).
      if (isQuotaError(e)) {
        window.dispatchEvent(new CustomEvent(STORAGE_FULL_EVENT));
      }
    }
  });

  useEffect(() => {
    if (debounceMs <= 0) {
      persist(value);
      return;
    }
    const id = window.setTimeout(() => persist(value), debounceMs);
    return () => window.clearTimeout(id);
  }, [value, persist, debounceMs]);

  // Keep open tabs (and sibling hooks in the same tab) in sync.
  useEffect(() => {
    function applyExternalRaw(newValue: string | null) {
      if (newValue === lastSavedRef.current) return;
      lastSavedRef.current = newValue;
      const next = parseRaw(newValue, initialRef.current);
      valueRef.current = next;
      setValue(next);
    }
    function onStorage(e: StorageEvent) {
      if (e.storageArea !== window.localStorage || e.key !== key) return;
      applyExternalRaw(e.newValue);
    }
    function onSameTab(e: Event) {
      const detail = (e as CustomEvent<SameTabSyncDetail>).detail;
      if (!detail || detail.key !== key) return;
      applyExternalRaw(detail.newValue);
    }
    window.addEventListener("storage", onStorage);
    window.addEventListener(SAME_TAB_STORAGE_EVENT, onSameTab);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SAME_TAB_STORAGE_EVENT, onSameTab);
    };
  }, [key]);

  // Never drop a pending debounced write when the tab hides/closes or the
  // component unmounts.
  useEffect(() => {
    if (debounceMs <= 0) return;
    const flush = () => persist(valueRef.current);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
      flush();
    };
  }, [persist, debounceMs]);

  return [value, setValue] as const;
}

function isQuotaError(e: unknown): boolean {
  return (
    e instanceof DOMException &&
    (e.name === "QuotaExceededError" ||
      e.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
      e.code === 22)
  );
}

function readRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function parseRaw<T>(raw: string | null, fallback: T): T {
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
