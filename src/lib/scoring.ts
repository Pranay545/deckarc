import { evaluateTempo, formatBpmDelta } from "./bpm";
import { evaluateHarmony } from "./camelot";
import {
  arcLabelForSlot,
  energyFitScore,
  energyTargetForSlot,
  evaluateEnergy,
} from "./energy";
import { playableDurationSec } from "./tracks";
import type {
  ScoringSettings,
  Setlist,
  SetlistAnalysis,
  SetlistSlotView,
  SetlistStats,
  Track,
  TransitionContext,
  TransitionEvaluation,
} from "./types";

export const DEFAULT_SCORING_SETTINGS: ScoringSettings = {
  harmonicWeight: 45,
  bpmWeight: 30,
  energyWeight: 25,
  bpmTolerance: 4,
  allowHalfDoubleTime: true,
};

export interface ScoringPreset {
  id: string;
  name: string;
  description: string;
  settings: Pick<
    ScoringSettings,
    "harmonicWeight" | "bpmWeight" | "energyWeight"
  >;
}

export const SCORING_PRESETS: ScoringPreset[] = [
  {
    id: "balanced",
    name: "Balanced",
    description: "Harmony leads, tempo and arc stay in the conversation.",
    settings: { harmonicWeight: 45, bpmWeight: 30, energyWeight: 25 },
  },
  {
    id: "harmonic",
    name: "Harmonic-first",
    description: "Prioritise perfectly blended keys over tempo stretch.",
    settings: { harmonicWeight: 60, bpmWeight: 18, energyWeight: 22 },
  },
  {
    id: "tempo",
    name: "Tempo-locked",
    description: "Keep every blend tight; tolerate more harmonic movement.",
    settings: { harmonicWeight: 30, bpmWeight: 48, energyWeight: 22 },
  },
  {
    id: "arc",
    name: "Arc-led",
    description: "Let the energy journey drive the sequence.",
    settings: { harmonicWeight: 32, bpmWeight: 25, energyWeight: 43 },
  },
];

export function normaliseWeights(settings: ScoringSettings): {
  harmonic: number;
  bpm: number;
  energy: number;
} {
  const harmonic = Math.max(0, settings.harmonicWeight);
  const bpm = Math.max(0, settings.bpmWeight);
  const energy = Math.max(0, settings.energyWeight);
  const total = harmonic + bpm + energy;
  if (total <= 0) return { harmonic: 1 / 3, bpm: 1 / 3, energy: 1 / 3 };
  return { harmonic: harmonic / total, bpm: bpm / total, energy: energy / total };
}

function roundScore(value: number): number {
  return Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;
}

function harmonicMoveLabel(evaluation: ReturnType<typeof evaluateHarmony>): string {
  if (evaluation.relation === "same-key") return "same key";
  if (evaluation.relation === "relative") return "relative major/minor";
  if (evaluation.relation === "tritone") return "tritone clash";
  if (evaluation.relation === "adjacent") {
    return `${evaluation.steps > 0 ? "+" : ""}${evaluation.steps} Camelot`;
  }
  if (evaluation.relation === "two-step") {
    return `${evaluation.steps > 0 ? "+" : ""}${evaluation.steps} Camelot lift`;
  }
  if (evaluation.relation === "diagonal") {
    return `diagonal ${evaluation.steps > 0 ? "+" : ""}${evaluation.steps}`;
  }
  if (evaluation.relation === "three-step") return "3-step move";
  return `${evaluation.steps > 0 ? "+" : ""}${evaluation.steps} Camelot`;
}

function tempoMoveLabel(
  evaluation: ReturnType<typeof evaluateTempo>,
  fromBpm: number,
  toBpm: number,
): string {
  if (evaluation.mode === "half-time") return "half-time match";
  if (evaluation.mode === "double-time") return "double-time match";
  if (evaluation.mode === "clash") {
    return `${formatBpmDelta(toBpm - fromBpm)} clash`;
  }
  return formatBpmDelta(toBpm - fromBpm);
}

/**
 * Deterministic A -> B transition score.
 *
 * total = harmonic * harmonicWeight + tempo * bpmWeight + energy * energyWeight,
 * with weights normalised to 1.0.
 */
export function evaluateTransition(
  from: Track,
  to: Track,
  context: TransitionContext,
): TransitionEvaluation {
  const harmonic = evaluateHarmony(from.key, to.key);
  const tempo = evaluateTempo(from.bpm, to.bpm, {
    bpmTolerance: context.settings.bpmTolerance,
    allowHalfDoubleTime: context.settings.allowHalfDoubleTime,
  });
  const energy = evaluateEnergy(
    from.energy,
    to.energy,
    context.previousTargetEnergy,
    context.targetEnergy,
  );
  const weights = normaliseWeights(context.settings);
  const weighted =
    harmonic.score * weights.harmonic +
    tempo.score * weights.bpm +
    energy.score * weights.energy;
  const hasSevereClash =
    harmonic.score < 30 || tempo.score < 25 || energy.fitScore < 20;
  const total = roundScore(hasSevereClash ? Math.min(weighted, 59.5) : weighted);

  const warnings: string[] = [];
  if (harmonic.warning) warnings.push(harmonic.warning);
  if (tempo.warning) warnings.push(tempo.warning);
  if (energy.fitScore < 45) {
    warnings.push(
      `Energy ${to.energy}/10 is ${Math.abs(to.energy - context.targetEnergy).toFixed(
        1,
      )} points off this slot's target ${context.targetEnergy.toFixed(1)}.`,
    );
  }

  const summary = [
    `${from.key} -> ${to.key} (${harmonicMoveLabel(harmonic)})`,
    tempoMoveLabel(tempo, from.bpm, to.bpm),
    context.arcLabel,
  ].join(" · ");

  return {
    total,
    harmonic,
    tempo,
    energy,
    summary,
    warnings,
  };
}

export function analyseSetlist(
  setlist: Setlist,
  tracksById: ReadonlyMap<string, Track>,
  settings: ScoringSettings,
): SetlistAnalysis {
  const tracks = setlist.trackIds
    .map((id) => tracksById.get(id))
    .filter((track): track is Track => track !== undefined);
  const total = tracks.length;
  const targets = tracks.map((_, index) =>
    energyTargetForSlot(
      setlist.curve,
      index,
      total,
      setlist.customTargets,
    ),
  );

  const slots: SetlistSlotView[] = tracks.map((track, index) => {
    const targetEnergy = targets[index] ?? 6;
    const previousTargetEnergy = targets[index - 1] ?? targetEnergy;
    const arcLabel = arcLabelForSlot(setlist.curve, index, total);
    const previous = tracks[index - 1];
    const transition =
      previous === undefined
        ? null
        : evaluateTransition(previous, track, {
            settings,
            targetEnergy,
            previousTargetEnergy,
            arcLabel,
          });
    return { index, track, targetEnergy, arcLabel, transition };
  });

  const transitions = slots
    .map((slot) => slot.transition)
    .filter((evaluation): evaluation is TransitionEvaluation => evaluation !== null);

  const transitionScore =
    transitions.length > 0
      ? roundScore(
          transitions.reduce((sum, evaluation) => sum + evaluation.total, 0) /
            transitions.length,
        )
      : 100;

  const arcFitScore =
    total > 0
      ? roundScore(
          slots.reduce(
            (sum, slot) => sum + energyFitScore(slot.track.energy, slot.targetEnergy),
            0,
          ) / total,
        )
      : 0;

  const overallScore =
    total === 0
      ? 0
      : roundScore(
          slots.reduce(
            (sum, slot) =>
              sum + (slot.transition?.total ?? energyFitScore(slot.track.energy, slot.targetEnergy)),
            0,
          ) / total,
        );

  let weakestTransitionIndex: number | null = null;
  let weakestTransitionScore: number | null = null;
  for (const slot of slots) {
    if (!slot.transition) continue;
    if (weakestTransitionScore === null || slot.transition.total < weakestTransitionScore) {
      weakestTransitionScore = slot.transition.total;
      weakestTransitionIndex = slot.index;
    }
  }

  const stats: SetlistStats = {
    trackCount: total,
    totalRuntimeSec: tracks.reduce((sum, track) => sum + playableDurationSec(track), 0),
    averageBpm:
      total > 0
        ? Math.round(
            (tracks.reduce((sum, track) => sum + track.bpm, 0) / total) * 10,
          ) / 10
        : 0,
    averageEnergy:
      total > 0
        ? Math.round(
            (tracks.reduce((sum, track) => sum + track.energy, 0) / total) * 10,
          ) / 10
        : 0,
    arcFitScore,
    transitionScore,
    overallScore,
    weakestTransitionIndex,
    weakestTransitionScore,
  };

  return { slots, stats };
}

/** Score an explicit sequence of tracks. Used by Auto-Arrange and tests. */
export function scoreArrangement(
  tracks: Track[],
  setlist: Setlist,
  settings: ScoringSettings,
): number {
  if (tracks.length === 0) return 0;
  const total = tracks.length;
  let score = 0;
  for (let index = 0; index < total; index += 1) {
    const track = tracks[index];
    if (!track) continue;
    const target = energyTargetForSlot(
      setlist.curve,
      index,
      total,
      setlist.customTargets,
    );
    const previousTarget =
      index === 0
        ? target
        : energyTargetForSlot(
            setlist.curve,
            index - 1,
            total,
            setlist.customTargets,
          );
    score += energyFitScore(track.energy, target);
    const previous = tracks[index - 1];
    if (previous) {
      score += evaluateTransition(previous, track, {
        settings,
        targetEnergy: target,
        previousTargetEnergy: previousTarget,
        arcLabel: arcLabelForSlot(setlist.curve, index, total),
      }).total;
    }
  }
  return roundScore(score);
}
