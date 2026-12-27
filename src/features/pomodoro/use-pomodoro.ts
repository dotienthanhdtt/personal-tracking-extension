import { useEffect, useRef, useState } from "react";
import {
  cancelExtensionPomodoroNotify,
  DEFAULT_MAC_FOCUS,
  getExtensionRuntime,
  normalizeMacFocusConfig,
  POST_DND_NOTIFY_DELAY_MS,
  runMacShortcut,
  scheduleExtensionPomodoroNotify,
  syncExtensionFocusAlarm,
  type MacFocusConfig,
} from "../../lib/mac-focus";
import { ensureNotifyPermission, notify, playChime } from "../../lib/notify";
import { useLocalStorage } from "../../lib/use-local-storage";
import {
  computeSecondsLeft,
  DEFAULT_SESSION,
  findPreset,
  normalizeSession,
  PRESETS,
  presetSeconds,
  SESSION_KEY,
  STALE_CHIME_THRESHOLD_MS,
  withCrossTabLock,
  type PomodoroSession,
  type Preset,
} from "./pomodoro-session";

export { PRESETS, type Preset };

/** Cross-tab synced focus timer (no break phase) with Mac Focus automation. */
export function usePomodoro() {
  const [rawSession, setRawSession] = useLocalStorage<PomodoroSession>(
    SESSION_KEY,
    DEFAULT_SESSION,
  );
  const [rawMacFocus, setRawMacFocus] = useLocalStorage<MacFocusConfig>(
    "pt.mac-focus",
    DEFAULT_MAC_FOCUS,
  );
  const [, setTick] = useState(0);

  const session = normalizeSession(rawSession);
  const preset = findPreset(session.presetId);
  const { running } = session;
  const total = presetSeconds(preset);
  const secondsLeft = Math.min(total, computeSecondsLeft(session));
  const macFocus = normalizeMacFocusConfig(rawMacFocus);

  const macFocusRef = useRef(macFocus);
  macFocusRef.current = macFocus;
  const rollingOverEndAtRef = useRef<number | null>(null);
  const delayedNotifyTimerRef = useRef<number | null>(null);

  function clearPendingNotify() {
    if (delayedNotifyTimerRef.current !== null) {
      window.clearTimeout(delayedNotifyTimerRef.current);
      delayedNotifyTimerRef.current = null;
    }
    cancelExtensionPomodoroNotify();
  }

  function scheduleBrowserNotify(title: string, message: string, delayMs: number) {
    if (delayedNotifyTimerRef.current !== null) {
      window.clearTimeout(delayedNotifyTimerRef.current);
      delayedNotifyTimerRef.current = null;
    }
    const delegated = scheduleExtensionPomodoroNotify({ delayMs, title, message });
    if (delegated) return;

    if (delayMs <= 0) {
      notify(title, message);
      return;
    }
    delayedNotifyTimerRef.current = window.setTimeout(() => {
      delayedNotifyTimerRef.current = null;
      notify(title, message);
    }, delayMs);
  }

  useEffect(() => {
    return () => {
      if (delayedNotifyTimerRef.current !== null) {
        window.clearTimeout(delayedNotifyTimerRef.current);
      }
    };
  }, []);

  function applyFocusSideEffects(
    next: PomodoroSession,
    cfg: MacFocusConfig = macFocusRef.current,
  ) {
    const activePreset = findPreset(next.presetId);
    syncExtensionFocusAlarm(next.running ? next.endAt : null, cfg, {
      focusMinutes: activePreset.focus,
    });
    if (next.running && cfg.enabled) {
      runMacShortcut(cfg.shortcutName, "on", next.endAt);
    } else {
      runMacShortcut(cfg.shortcutName, "off");
    }
  }

  // Re-render every 250ms while running so every open tab counts down smoothly.
  useEffect(() => {
    if (!running) return;
    const bump = () => setTick((n) => n + 1);
    const runtime = getExtensionRuntime();
    const onExtMessage = (msg: { type?: string }) => {
      if (msg?.type === "POMODORO_ALARM_FIRED") bump();
    };
    runtime?.onMessage?.addListener(onExtMessage);
    const id = window.setInterval(bump, 250);
    document.addEventListener("visibilitychange", bump);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", bump);
      runtime?.onMessage?.removeListener(onExtMessage);
    };
  }, [running]);

  // Complete once across all open tabs when an active countdown hits zero.
  useEffect(() => {
    if (!running || session.endAt === null || secondsLeft > 0) return;
    const finishedEndAt = session.endAt;
    if (rollingOverEndAtRef.current === finishedEndAt) return;
    rollingOverEndAtRef.current = finishedEndAt;

    withCrossTabLock("pt-pomodoro-rollover", () => {
      let latest = DEFAULT_SESSION;
      try {
        const raw = window.localStorage.getItem(SESSION_KEY);
        latest = normalizeSession(raw ? JSON.parse(raw) : null);
      } catch {
        latest = session;
      }

      if (!latest.running || latest.endAt !== finishedEndAt) {
        setRawSession(latest);
        return;
      }

      const latestPreset = findPreset(latest.presetId);
      const nextSession: PomodoroSession = {
        presetId: latestPreset.id,
        running: false,
        endAt: null,
        pausedSeconds: presetSeconds(latestPreset),
      };

      try {
        window.localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
      } catch {
        // Fallback to React state persistence if quota/access fails.
      }
      setRawSession(nextSession);

      // 1) Clear active alarm and turn off macOS Do Not Disturb immediately at 00:00.
      syncExtensionFocusAlarm(null, macFocusRef.current, {
        focusMinutes: latestPreset.focus,
      });
      runMacShortcut(macFocusRef.current.shortcutName, "off");

      // 2) Play chime immediately, then wait 30s after DND turns off before firing browser notification.
      if (Date.now() - finishedEndAt <= STALE_CHIME_THRESHOLD_MS) {
        playChime();
        scheduleBrowserNotify(
          "Hoàn thành phiên tập trung",
          `Đã hoàn thành ${latestPreset.focus} phút tập trung.`,
          macFocusRef.current.enabled ? POST_DND_NOTIFY_DELAY_MS : 0,
        );
      }
    });
  }, [running, session, secondsLeft, setRawSession]);

  function toggle() {
    ensureNotifyPermission();
    if (!running) clearPendingNotify();
    const rem = computeSecondsLeft(session) || total;
    const next: PomodoroSession = running
      ? { ...session, running: false, endAt: null, pausedSeconds: rem }
      : {
          ...session,
          running: true,
          endAt: Date.now() + rem * 1000,
          pausedSeconds: rem,
        };
    setRawSession(next);
    applyFocusSideEffects(next);
  }

  function selectPreset(nextPreset: Preset) {
    clearPendingNotify();
    const next: PomodoroSession = {
      presetId: nextPreset.id,
      running: false,
      endAt: null,
      pausedSeconds: presetSeconds(nextPreset),
    };
    setRawSession(next);
    applyFocusSideEffects(next);
  }

  function reset() {
    clearPendingNotify();
    const next: PomodoroSession = {
      ...session,
      running: false,
      endAt: null,
      pausedSeconds: total,
    };
    setRawSession(next);
    applyFocusSideEffects(next);
  }

  function updateMacFocus(patch: Partial<MacFocusConfig>) {
    const nextCfg = normalizeMacFocusConfig({ ...macFocus, ...patch });
    setRawMacFocus(nextCfg);
    applyFocusSideEffects(session, nextCfg);
  }

  return {
    preset,
    presets: PRESETS,
    secondsLeft,
    total,
    running,
    progress: Math.min(1, Math.max(0, 1 - secondsLeft / total)),
    macFocus,
    updateMacFocus,
    toggle,
    reset,
    selectPreset,
  };
}
