/**
 * Silent bridge from the web app / Edge extension to macOS Focus Mode via the
 * local background LaunchAgent (`http://127.0.0.1:47831`) — zero popups.
 */

export const MAC_FOCUS_HELPER_URL = "http://127.0.0.1:47831";
/** Wait 30s after turning Do Not Disturb off so macOS Notification Center doesn't suppress the banner. */
export const POST_DND_NOTIFY_DELAY_MS = 30_000;

export type MacFocusConfig = {
  enabled: boolean;
  shortcutName: string;
};

export function isMacPlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
}

export const DEFAULT_MAC_FOCUS: MacFocusConfig = {
  enabled: isMacPlatform(),
  shortcutName: "focus",
};

export function normalizeMacFocusConfig(
  raw: Partial<MacFocusConfig> | null | undefined,
): MacFocusConfig {
  return {
    enabled:
      typeof raw?.enabled === "boolean"
        ? raw.enabled
        : DEFAULT_MAC_FOCUS.enabled,
    shortcutName:
      typeof raw?.shortcutName === "string" && raw.shortcutName.trim()
        ? raw.shortcutName
        : "focus",
  };
}

type ExtensionMessage =
  | {
      type: "SYNC_POMODORO_ALARM";
      endAt: number | null;
      phase: "focus" | "break";
      shortcutName: string;
      macFocusEnabled: boolean;
      focusMinutes: number;
      breakMinutes: number;
    }
  | {
      type: "SCHEDULE_POMODORO_NOTIFY";
      delayMs: number;
      title: string;
      message: string;
    }
  | {
      type: "CANCEL_POMODORO_NOTIFY";
    };

type ExtensionRuntime = {
  id?: string;
  sendMessage?: (msg: ExtensionMessage) => Promise<unknown> | void;
  onMessage?: {
    addListener: (fn: (msg: { type?: string }) => void) => void;
    removeListener: (fn: (msg: { type?: string }) => void) => void;
  };
};

export function getExtensionRuntime(): ExtensionRuntime | undefined {
  const g = globalThis as unknown as { chrome?: { runtime?: ExtensionRuntime } };
  return g.chrome?.runtime;
}

/** Check whether the background LaunchAgent helper is reachable on localhost. */
export async function checkMacFocusHelper(): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(`${MAC_FOCUS_HELPER_URL}/health`, {
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Trigger the configured Apple Shortcut silently in the background via the
 * local Node helper (`keepalive: true` ensures unload/background calls succeed).
 */
export function runMacShortcut(
  shortcutName: string,
  state: "on" | "off" | "toggle" = "toggle",
  endAt?: number | null,
): void {
  const clean = shortcutName.trim();
  if (!clean || !isMacPlatform() || typeof fetch === "undefined") return;

  void fetch(`${MAC_FOCUS_HELPER_URL}/focus`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      shortcut: clean,
      state,
      ...(typeof endAt === "number" ? { endAt } : {}),
    }),
    keepalive: true,
  }).catch(() => {
    // Helper offline — fail silently without popping any browser prompt.
  });
}

/** Keep an MV3 alarm in sync so Edge Sleeping Tabs cannot freeze a focus/break session. */
export function syncExtensionFocusAlarm(
  endAt: number | null,
  config: MacFocusConfig,
  opts: { phase?: "focus" | "break"; focusMinutes?: number; breakMinutes?: number } = {},
): void {
  const runtime = getExtensionRuntime();
  if (!runtime?.id || !runtime.sendMessage) return;
  try {
    void Promise.resolve(
      runtime.sendMessage({
        type: "SYNC_POMODORO_ALARM",
        endAt,
        phase: opts.phase ?? "focus",
        shortcutName: config.shortcutName.trim() || "focus",
        macFocusEnabled: config.enabled,
        focusMinutes: opts.focusMinutes ?? 25,
        breakMinutes: opts.breakMinutes ?? 5,
      }),
    ).catch(() => {});
  } catch {
    // Ignore outside extension context.
  }
}

/** Delegate a delayed browser notification to the MV3 service worker (returns true if in extension). */
export function scheduleExtensionPomodoroNotify(params: {
  delayMs: number;
  title: string;
  message: string;
}): boolean {
  const runtime = getExtensionRuntime();
  if (!runtime?.id || !runtime.sendMessage) return false;
  try {
    void Promise.resolve(
      runtime.sendMessage({
        type: "SCHEDULE_POMODORO_NOTIFY",
        ...params,
      }),
    ).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

export function cancelExtensionPomodoroNotify(): void {
  const runtime = getExtensionRuntime();
  if (!runtime?.id || !runtime.sendMessage) return;
  try {
    void Promise.resolve(
      runtime.sendMessage({ type: "CANCEL_POMODORO_NOTIFY" }),
    ).catch(() => {});
  } catch {
    // Ignore outside extension context.
  }
}
