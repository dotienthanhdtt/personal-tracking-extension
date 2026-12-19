export type Phase = "focus" | "break";

export type Preset = {
  id: string;
  label: string;
  focus: number; // minutes
  break: number; // minutes
};

export const PRESETS: Preset[] = [
  { id: "classic", label: "Cổ điển", focus: 25, break: 5 },
  { id: "deep", label: "Chuyên sâu", focus: 50, break: 10 },
];

export const SESSION_KEY = "pt.pomodoro-session";
export const STALE_CHIME_THRESHOLD_MS = 15_000;

export type PomodoroSession = {
  presetId: string;
  phase: Phase;
  running: boolean;
  endAt: number | null;
  pausedSeconds: number;
};

export const DEFAULT_SESSION: PomodoroSession = {
  presetId: PRESETS[0].id,
  phase: "focus",
  running: false,
  endAt: null,
  pausedSeconds: PRESETS[0].focus * 60,
};

export function findPreset(id: string | undefined): Preset {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0];
}

export function phaseSeconds(preset: Preset, phase: Phase): number {
  return (phase === "focus" ? preset.focus : preset.break) * 60;
}

export function normalizeSession(
  raw: Partial<PomodoroSession> | null | undefined,
): PomodoroSession {
  const preset = findPreset(raw?.presetId);
  const phase: Phase = raw?.phase === "break" ? "break" : "focus";
  const fallbackSec = phaseSeconds(preset, phase);
  const pausedSeconds =
    typeof raw?.pausedSeconds === "number" && raw.pausedSeconds >= 0
      ? Math.round(raw.pausedSeconds)
      : fallbackSec;
  const running = Boolean(raw?.running) && typeof raw?.endAt === "number";
  return {
    presetId: preset.id,
    phase,
    running,
    endAt: running ? (raw!.endAt as number) : null,
    pausedSeconds,
  };
}

export function computeSecondsLeft(session: PomodoroSession): number {
  if (session.running && session.endAt !== null) {
    return Math.max(0, Math.ceil((session.endAt - Date.now()) / 1000));
  }
  return Math.max(0, session.pausedSeconds);
}

export function withCrossTabLock(name: string, fn: () => void): void {
  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    void navigator.locks.request(name, () => {
      fn();
    });
    return;
  }
  fn();
}
