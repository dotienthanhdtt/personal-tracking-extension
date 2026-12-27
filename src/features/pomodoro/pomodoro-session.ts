export type Preset = {
  id: string;
  focus: number; // minutes
};

export const PRESETS: Preset[] = [
  { id: "10m", focus: 10 },
  { id: "30m", focus: 30 },
  { id: "60m", focus: 60 },
  { id: "120m", focus: 120 },
  { id: "180m", focus: 180 },
  { id: "240m", focus: 240 },
];

export const DEFAULT_PRESET: Preset = PRESETS[1]; // 30 phút

export const SESSION_KEY = "pt.pomodoro-session";
export const STALE_CHIME_THRESHOLD_MS = 15_000;

export type PomodoroSession = {
  presetId: string;
  running: boolean;
  endAt: number | null;
  pausedSeconds: number;
};

export const DEFAULT_SESSION: PomodoroSession = {
  presetId: DEFAULT_PRESET.id,
  running: false,
  endAt: null,
  pausedSeconds: DEFAULT_PRESET.focus * 60,
};

export function findPreset(id: string | undefined): Preset {
  if (id === "deep") return PRESETS[2]; // 60m
  if (id === "classic") return DEFAULT_PRESET; // 30m
  return PRESETS.find((p) => p.id === id) ?? DEFAULT_PRESET;
}

export function presetSeconds(preset: Preset): number {
  return preset.focus * 60;
}

export function normalizeSession(
  raw: (Partial<PomodoroSession> & { phase?: string }) | null | undefined,
): PomodoroSession {
  const isKnownPreset = PRESETS.some((p) => p.id === raw?.presetId);
  const wasLegacyBreak = raw?.phase === "break";
  const preset = findPreset(raw?.presetId);
  const fullSec = presetSeconds(preset);

  // Migrate legacy 25/5 or 50/10 or old break sessions cleanly to the new preset duration.
  if (!isKnownPreset || wasLegacyBreak) {
    return {
      presetId: preset.id,
      running: false,
      endAt: null,
      pausedSeconds: fullSec,
    };
  }

  const pausedSeconds =
    typeof raw?.pausedSeconds === "number" && raw.pausedSeconds >= 0
      ? Math.min(fullSec, Math.round(raw.pausedSeconds))
      : fullSec;
  const running = Boolean(raw?.running) && typeof raw?.endAt === "number";
  return {
    presetId: preset.id,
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
