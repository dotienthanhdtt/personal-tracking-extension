import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_MAC_FOCUS,
  getExtensionRuntime,
  normalizeMacFocusConfig,
  runMacShortcut,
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
  phaseSeconds,
  PRESETS,
  SESSION_KEY,
  STALE_CHIME_THRESHOLD_MS,
  withCrossTabLock,
  type Phase,
  type PomodoroSession,
  type Preset,
} from "./pomodoro-session";

export { PRESETS, type Phase, type Preset };

/** Cross-tab synced countdown timer that auto-flips focus/break & Mac Focus. */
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
  const { phase, running } = session;
  const total = phaseSeconds(preset, phase);
  const secondsLeft = computeSecondsLeft(session);
  const macFocus = normalizeMacFocusConfig(rawMacFocus);

  const macFocusRef = useRef(macFocus);
  macFocusRef.current = macFocus;
  const rollingOverEndAtRef = useRef<number | null>(null);

  function applyFocusSideEffects(
    next: PomodoroSession,
    cfg: MacFocusConfig = macFocusRef.current,
  ) {
    const activeFocus = next.running && next.phase === "focus";
    syncExtensionFocusAlarm(activeFocus ? next.endAt : null, cfg);
    if (activeFocus && cfg.enabled) {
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

  // Roll over once across all open tabs when an active countdown hits zero.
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
      const wasFocus = latest.phase === "focus";
      const nextPhase: Phase = wasFocus ? "break" : "focus";
      const nextSession: PomodoroSession = {
        presetId: latestPreset.id,
        phase: nextPhase,
        running: false,
        endAt: null,
        pausedSeconds: phaseSeconds(latestPreset, nextPhase),
      };

      try {
        window.localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
      } catch {
        // Fallback to React state persistence if quota/access fails.
      }
      setRawSession(nextSession);

      if (wasFocus) {
        syncExtensionFocusAlarm(null, macFocusRef.current);
        runMacShortcut(macFocusRef.current.shortcutName, "off");
      }

      if (Date.now() - finishedEndAt <= STALE_CHIME_THRESHOLD_MS) {
        playChime();
        if (wasFocus) {
          notify("Hết giờ tập trung", `Nghỉ ${latestPreset.break} phút nhé.`);
        } else {
          notify("Hết giờ nghỉ", `Quay lại tập trung ${latestPreset.focus} phút.`);
        }
      }
    });
  }, [running, session, secondsLeft, setRawSession]);

  function toggle() {
    ensureNotifyPermission();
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
    const next: PomodoroSession = {
      presetId: nextPreset.id,
      phase: "focus",
      running: false,
      endAt: null,
      pausedSeconds: nextPreset.focus * 60,
    };
    setRawSession(next);
    applyFocusSideEffects(next);
  }

  function reset() {
    const next: PomodoroSession = {
      ...session,
      running: false,
      endAt: null,
      pausedSeconds: total,
    };
    setRawSession(next);
    applyFocusSideEffects(next);
  }

  function switchPhase() {
    const nextPhase: Phase = phase === "focus" ? "break" : "focus";
    const nextTotal = phaseSeconds(preset, nextPhase);
    const next: PomodoroSession = {
      ...session,
      phase: nextPhase,
      pausedSeconds: nextTotal,
      endAt: running ? Date.now() + nextTotal * 1000 : null,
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
    phase,
    secondsLeft,
    total,
    running,
    progress: 1 - secondsLeft / total,
    macFocus,
    updateMacFocus,
    toggle,
    reset,
    selectPreset,
    switchPhase,
  };
}
