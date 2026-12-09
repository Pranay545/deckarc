import type { TempoEvaluation, TempoMode } from "./types";

export const MIN_BPM = 20;
export const MAX_BPM = 300;
export const MIN_ENERGY = 1;
export const MAX_ENERGY = 10;
export const MIN_TRACK_DURATION_SEC = 1;
export const MAX_TRACK_DURATION_SEC = 6 * 60 * 60;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampBpm(value: number, fallback = 120): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.round(clamp(value, MIN_BPM, MAX_BPM) * 10) / 10;
}

export function clampEnergy(value: number, fallback = 5): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.round(clamp(value, MIN_ENERGY, MAX_ENERGY));
}

export function clampDurationSec(value: number, fallback = 300): number {
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.round(clamp(value, MIN_TRACK_DURATION_SEC, MAX_TRACK_DURATION_SEC));
}

export function formatBpm(value: number): string {
  const safe = Math.round(value * 10) / 10;
  return Number.isInteger(safe) ? safe.toFixed(0) : safe.toFixed(1);
}

export function formatBpmDelta(delta: number): string {
  if (Math.abs(delta) < 0.05) return "0 BPM";
  const sign = delta > 0 ? "+" : "-";
  return `${sign}${formatBpm(Math.abs(delta))} BPM`;
}

function directScore(delta: number, tolerance: number): number {
  if (delta <= tolerance) {
    return 100 - (delta / Math.max(tolerance, 0.01)) * 15;
  }
  if (delta <= tolerance * 2) {
    return 85 - ((delta - tolerance) / Math.max(tolerance, 0.01)) * 20;
  }
  if (delta <= tolerance * 3) {
    return 65 - ((delta - tolerance * 2) / Math.max(tolerance, 0.01)) * 20;
  }
  if (delta <= tolerance * 4.5) {
    return 45 - ((delta - tolerance * 3) / Math.max(tolerance, 0.01)) * 25;
  }
  return 8;
}

function halfDoubleScore(delta: number, tolerance: number): number {
  if (delta <= tolerance) {
    return 88 - (delta / Math.max(tolerance, 0.01)) * 18;
  }
  if (delta <= tolerance * 2) {
    return 70 - ((delta - tolerance) / Math.max(tolerance, 0.01)) * 20;
  }
  if (delta <= tolerance * 3) {
    return 50 - ((delta - tolerance * 2) / Math.max(tolerance, 0.01)) * 20;
  }
  return 22;
}

export interface TempoOptions {
  bpmTolerance: number;
  allowHalfDoubleTime: boolean;
}

/**
 * Score tempo compatibility. Direct matching is preferred; half/double time is
 * only selected when it scores strictly better (or when direct is a clash).
 */
export function evaluateTempo(
  fromBpm: number,
  toBpm: number,
  options: TempoOptions,
): TempoEvaluation {
  const tolerance = clamp(options.bpmTolerance, 0.25, 20);
  const directDelta = Math.abs(fromBpm - toBpm);
  const factors: Array<{ factor: number; mode: TempoMode }> = [
    { factor: 1, mode: "direct" },
  ];

  if (options.allowHalfDoubleTime) {
    factors.push({ factor: 2, mode: "double-time" });
    factors.push({ factor: 0.5, mode: "half-time" });
  }

  const candidates = factors
    .map(({ factor, mode }) => {
      const effectiveDelta = Math.abs(fromBpm - toBpm * factor);
      const score =
        factor === 1
          ? directScore(effectiveDelta, tolerance)
          : halfDoubleScore(effectiveDelta, tolerance);
      return { factor, mode, effectiveDelta, score };
    })
    // A half/double factor that still leaves a huge gap is not a real match.
    .filter(
      (candidate) =>
        candidate.factor === 1 || candidate.effectiveDelta <= tolerance * 2.5,
    )
    .sort((a, b) => {
      if (Math.abs(a.score - b.score) > 0.0001) return b.score - a.score;
      return a.factor === 1 ? -1 : b.factor === 1 ? 1 : a.factor - b.factor;
    });

  const best = candidates[0] ?? {
    factor: 1,
    mode: "direct" as TempoMode,
    effectiveDelta: directDelta,
    score: 0,
  };
  const mode: TempoMode =
    best.factor === 1 && best.effectiveDelta > tolerance * 3
      ? "clash"
      : best.factor === 1 && best.effectiveDelta > tolerance
        ? "stretch"
        : best.mode;

  let label: string;
  switch (mode) {
    case "direct":
      label =
        directDelta < 0.05
          ? "Identical BPM"
          : `Within ${formatBpm(tolerance)} BPM tolerance`;
      break;
    case "stretch":
      label = `${formatBpm(directDelta)} BPM stretch`;
      break;
    case "half-time":
      label = `Half-time match (${formatBpm(fromBpm)} / 2 = ${formatBpm(toBpm)})`;
      break;
    case "double-time":
      label = `Double-time match (${formatBpm(fromBpm)} = ${formatBpm(toBpm)} x 2)`;
      break;
    case "clash":
      label = `${formatBpm(directDelta)} BPM clash`;
      break;
  }

  let warning: string | null = null;
  if (mode === "clash") {
    warning = `Tempo clash of ${formatBpm(directDelta)} BPM — use a transition tool, edit, or re-pitch.`;
  } else if (best.score < 55) {
    warning = `Tempo drift of ${formatBpm(best.effectiveDelta)} BPM is audible in a long blend.`;
  }

  return {
    score: Math.round(best.score * 10) / 10,
    delta: Math.round(directDelta * 10) / 10,
    effectiveDelta: Math.round(best.effectiveDelta * 10) / 10,
    playbackFactor: best.factor,
    mode,
    label,
    warning,
  };
}
