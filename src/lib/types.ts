/**
 * Shared domain types for Setlist Arc Planner.
 *
 * This module is intentionally framework-agnostic: nothing here imports React,
 * Next.js, or browser APIs so the whole domain can be unit-tested in Node.
 */

export const CAMELOT_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
export type CamelotNumber = (typeof CAMELOT_NUMBERS)[number];
export type CamelotLetter = "A" | "B";
/** Camelot notation, e.g. "8A" (A minor) or "8B" (C major). */
export type CamelotKey = `${CamelotNumber}${CamelotLetter}`;

export const TRACK_SOURCES = ["local-file", "manual"] as const;
export type TrackSource = (typeof TRACK_SOURCES)[number];

export interface Track {
  id: string;
  title: string;
  artist: string;
  /** Beats per minute. Validated/clamped to MIN_BPM..MAX_BPM. Decimals are allowed. */
  bpm: number;
  key: CamelotKey;
  /** Integer 1..10. */
  energy: number;
  durationSec: number;
  cueInSec: number;
  cueOutSec: number | null;
  /** Locks this track to its current setlist slot during Auto-Arrange. */
  locked: boolean;
  notes: string;
  source: TrackSource;
  /** name + size + lastModified, used to reuse cached analysis on re-scan. */
  fileFingerprint?: string;
}

export interface Crate {
  id: string;
  name: string;
  /** Human-readable folder label, e.g. "DJ-Crate (18 files)". */
  sourceLabel: string;
  tracks: Track[];
  createdAt: string;
  updatedAt: string;
}

export const ENERGY_CURVES = [
  "warmup-peak-cooldown",
  "steady-build",
  "roller",
  "custom",
] as const;
export type EnergyCurveId = (typeof ENERGY_CURVES)[number];

export interface Setlist {
  id: string;
  name: string;
  trackIds: string[];
  curve: EnergyCurveId;
  /**
   * Optional per-slot energy targets (1..10) used when curve === "custom".
   * Index-aligned with trackIds. Missing entries fall back to the default curve.
   */
  customTargets: number[];
  createdAt: string;
  updatedAt: string;
}

export interface ScoringSettings {
  /** Relative weights. They are normalised before scoring. */
  harmonicWeight: number;
  bpmWeight: number;
  energyWeight: number;
  /** Acceptable direct BPM difference before a warning is raised. */
  bpmTolerance: number;
  /** Treat 64 BPM as compatible with 128 BPM, etc. */
  allowHalfDoubleTime: boolean;
}

export interface AnalysisCacheEntry {
  bpm: number;
  key: CamelotKey;
  durationSec: number;
  /** Versioned so you can invalidate old analysis by bumping this. */
  engine: string;
  analyzedAt: string;
}

export interface PlannerState {
  schemaVersion: number;
  crates: Crate[];
  activeCrateId: string;
  setlists: Setlist[];
  activeSetlistId: string;
  settings: ScoringSettings;
  analysisCache: Record<string, AnalysisCacheEntry>;
  updatedAt: string;
}

export type HarmonicRelation =
  | "same-key"
  | "adjacent"
  | "relative"
  | "diagonal"
  | "two-step"
  | "three-step"
  | "tritone"
  | "distant";

export interface HarmonicEvaluation {
  score: number;
  relation: HarmonicRelation;
  /** Signed, wrapped number of Camelot steps from A to B. */
  steps: number;
  sameLetter: boolean;
  label: string;
  warning: string | null;
}

export type TempoMode = "direct" | "half-time" | "double-time" | "stretch" | "clash";

export interface TempoEvaluation {
  score: number;
  /** Absolute raw BPM difference. */
  delta: number;
  /** Difference after applying the best compatible playback-rate factor. */
  effectiveDelta: number;
  /** Playback factor at which B is compatible with A (1, 0.5, or 2). */
  playbackFactor: number;
  mode: TempoMode;
  label: string;
  warning: string | null;
}

export interface EnergyEvaluation {
  score: number;
  fitScore: number;
  movementScore: number;
  targetEnergy: number;
  previousTargetEnergy: number;
  actualDelta: number;
  targetDelta: number;
  label: string;
}

export interface TransitionEvaluation {
  /** Weighted 0..100 rating. */
  total: number;
  harmonic: HarmonicEvaluation;
  tempo: TempoEvaluation;
  energy: EnergyEvaluation;
  /** Compact human-readable reason, e.g. "8A -> 9A (+1 Camelot) · -1.5 BPM · Warmup ramp". */
  summary: string;
  warnings: string[];
}

export interface TransitionContext {
  settings: ScoringSettings;
  /** Energy target for the destination slot. */
  targetEnergy: number;
  /** Energy target for the source slot (used for movement alignment). */
  previousTargetEnergy: number;
  /** Short label describing that part of the arc. */
  arcLabel: string;
}

export interface SetlistSlotView {
  index: number;
  track: Track;
  targetEnergy: number;
  arcLabel: string;
  transition: TransitionEvaluation | null;
}

export interface SetlistStats {
  trackCount: number;
  totalRuntimeSec: number;
  averageBpm: number;
  averageEnergy: number;
  arcFitScore: number;
  transitionScore: number;
  overallScore: number;
  weakestTransitionIndex: number | null;
  weakestTransitionScore: number | null;
}

export interface SetlistAnalysis {
  slots: SetlistSlotView[];
  stats: SetlistStats;
}

export interface ScoredCandidate {
  track: Track;
  transition: TransitionEvaluation | null;
  rankScore: number;
}

export interface AutoArrangeResult {
  trackIds: string[];
  score: number;
  movedCount: number;
  lockedCount: number;
}

export interface CachedAnalysis {
  bpm: number;
  key: CamelotKey;
  durationSec: number;
  bpmConfidence: number;
  keyConfidence: number;
  engine: string;
}

export interface ParsedTrackName {
  title: string;
  artist: string;
  bpm: number | null;
  key: CamelotKey | null;
}

export interface PreviewSource {
  trackId: string;
  url: string;
  fileName: string;
}
