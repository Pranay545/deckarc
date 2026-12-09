import { clamp } from "./bpm";
import type { EnergyCurveId, EnergyEvaluation } from "./types";

export const ENERGY_CURVE_LABELS: Record<EnergyCurveId, string> = {
  "warmup-peak-cooldown": "Warm-up → Peak → Cool-down",
  "steady-build": "Steady Build",
  roller: "High-Energy Roller",
  custom: "Custom per-slot targets",
};

function smoothstep(value: number): number {
  const x = clamp(value, 0, 1);
  return x * x * (3 - 2 * x);
}

function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

function roundTarget(value: number): number {
  return Math.round(clamp(value, 1, 10) * 10) / 10;
}

function warmupTarget(index: number, total: number): number {
  if (total <= 1) return 5.5;
  const t = index / (total - 1);
  const peakAt = 0.68;
  if (t <= peakAt) {
    return roundTarget(lerp(3, 9.4, smoothstep(t / peakAt)));
  }
  return roundTarget(lerp(9.4, 4, smoothstep((t - peakAt) / (1 - peakAt))));
}

function steadyBuildTarget(index: number, total: number): number {
  if (total <= 1) return 6;
  const t = index / (total - 1);
  return roundTarget(lerp(3.5, 9, smoothstep(t)));
}

function rollerTarget(index: number, total: number): number {
  if (total <= 1) return 7.5;
  const t = index / (total - 1);
  return roundTarget(7.6 + 1.5 * Math.sin(t * Math.PI * 4 - Math.PI / 2));
}

export function energyTargetForSlot(
  curve: EnergyCurveId,
  index: number,
  total: number,
  customTargets: number[] = [],
): number {
  if (total <= 0) return 6;
  switch (curve) {
    case "warmup-peak-cooldown":
      return warmupTarget(index, total);
    case "steady-build":
      return steadyBuildTarget(index, total);
    case "roller":
      return rollerTarget(index, total);
    case "custom": {
      const custom = customTargets[index];
      if (typeof custom === "number" && Number.isFinite(custom)) {
        return roundTarget(custom);
      }
      // A custom curve with missing targets gracefully follows the default arc.
      return warmupTarget(index, total);
    }
  }
}

export function arcLabelForSlot(
  curve: EnergyCurveId,
  index: number,
  total: number,
): string {
  if (curve === "steady-build") {
    if (total <= 1) return "Steady build";
    const t = index / (total - 1);
    if (t < 0.34) return "Early build";
    if (t < 0.72) return "Mid build";
    return "Peak build";
  }

  if (curve === "roller") {
    if (total <= 1) return "Roller";
    const t = index / (total - 1);
    const wave = Math.sin(t * Math.PI * 4 - Math.PI / 2);
    if (wave > 0.55) return "Surge";
    if (wave < -0.55) return "Valley";
    return "Roll-through";
  }

  if (curve === "custom") {
    return "Custom target";
  }

  if (total <= 1) return "Warm-up";
  const t = index / (total - 1);
  if (t < 0.16) return "Warm-up";
  if (t < 0.48) return "Build";
  if (t < 0.72) return "Peak approach";
  if (t < 0.83) return "Peak";
  if (t < 0.94) return "Release";
  return "Cool-down";
}

/** 100 when the track energy exactly matches the target, falling to 0 at 7+ points off. */
export function energyFitScore(trackEnergy: number, targetEnergy: number): number {
  return Math.round(clamp(100 - Math.abs(trackEnergy - targetEnergy) * 14, 0, 100) * 10) / 10;
}

export function evaluateEnergy(
  previousEnergy: number | null,
  nextEnergy: number,
  previousTargetEnergy: number,
  targetEnergy: number,
): EnergyEvaluation {
  const fitScore = energyFitScore(nextEnergy, targetEnergy);

  if (previousEnergy === null) {
    return {
      score: fitScore,
      fitScore,
      movementScore: 100,
      targetEnergy,
      previousTargetEnergy,
      actualDelta: 0,
      targetDelta: 0,
      label: "Arc fit",
    };
  }

  const actualDelta = nextEnergy - previousEnergy;
  const targetDelta = targetEnergy - previousTargetEnergy;
  const movementScore = Math.round(
    clamp(100 - Math.abs(actualDelta - targetDelta) * 18, 0, 100) * 10,
  ) / 10;
  const score = Math.round((fitScore * 0.62 + movementScore * 0.38) * 10) / 10;

  let label: string;
  if (Math.abs(actualDelta) < 0.5) label = "Plateau";
  else if (targetDelta >= 1) label = actualDelta >= 1 ? "Build" : "Missed build";
  else if (targetDelta <= -1) label = actualDelta <= -1 ? "Cool-down" : "Held high";
  else label = actualDelta > 0 ? "Energy lift" : "Energy dip";

  return {
    score,
    fitScore,
    movementScore,
    targetEnergy,
    previousTargetEnergy,
    actualDelta,
    targetDelta: Math.round(targetDelta * 10) / 10,
    label,
  };
}

/** Build a starting custom curve from the default warm-up arc. */
export function createCustomTargets(total: number): number[] {
  return Array.from({ length: Math.max(0, total) }, (_, index) =>
    energyTargetForSlot("warmup-peak-cooldown", index, total),
  );
}
