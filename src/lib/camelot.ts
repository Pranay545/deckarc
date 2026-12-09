import type {
  CamelotKey,
  CamelotLetter,
  CamelotNumber,
  HarmonicEvaluation,
  HarmonicRelation,
} from "./types";
import { CAMELOT_NUMBERS } from "./types";

/** Musical label for every Camelot position on both wheels. */
export const CAMELOT_MUSICAL_KEYS: Record<CamelotKey, string> = {
  "1A": "Abm",
  "2A": "Ebm",
  "3A": "Bbm",
  "4A": "Fm",
  "5A": "Cm",
  "6A": "Gm",
  "7A": "Dm",
  "8A": "Am",
  "9A": "Em",
  "10A": "Bm",
  "11A": "F#m",
  "12A": "C#m",
  "1B": "B",
  "2B": "F#",
  "3B": "Db",
  "4B": "Ab",
  "5B": "Eb",
  "6B": "Bb",
  "7B": "F",
  "8B": "C",
  "9B": "G",
  "10B": "D",
  "11B": "A",
  "12B": "E",
};

/** Pitch-class (0 = C) for each Camelot key. Used by the audio key detector. */
export const CAMELOT_PITCH_CLASSES: Record<CamelotKey, number> = {
  "1A": 8,
  "2A": 3,
  "3A": 10,
  "4A": 5,
  "5A": 0,
  "6A": 7,
  "7A": 2,
  "8A": 9,
  "9A": 4,
  "10A": 11,
  "11A": 6,
  "12A": 1,
  "1B": 11,
  "2B": 6,
  "3B": 1,
  "4B": 8,
  "5B": 3,
  "6B": 10,
  "7B": 5,
  "8B": 0,
  "9B": 7,
  "10B": 2,
  "11B": 9,
  "12B": 4,
};

export const ALL_CAMELOT_KEYS: CamelotKey[] = CAMELOT_NUMBERS.flatMap((number) => [
  `${number}A` as CamelotKey,
  `${number}B` as CamelotKey,
]);

const CAMELOT_PATTERN = /^(?:[1-9]|1[0-2])[AB]$/;

export function isCamelotKey(value: unknown): value is CamelotKey {
  return typeof value === "string" && CAMELOT_PATTERN.test(value);
}

export function parseCamelotKey(value: string): CamelotKey | null {
  const cleaned = value.trim().toUpperCase().replace(/\s+/g, "");
  return isCamelotKey(cleaned) ? cleaned : null;
}

export function splitCamelotKey(key: CamelotKey): {
  number: CamelotNumber;
  letter: CamelotLetter;
} {
  const number = Number(key.slice(0, -1)) as CamelotNumber;
  const letter = key.slice(-1) as CamelotLetter;
  return { number, letter };
}

export function formatMusicalKey(key: CamelotKey): string {
  return CAMELOT_MUSICAL_KEYS[key];
}

/** "8A · Am" */
export function formatCamelotKey(key: CamelotKey): string {
  return `${key} · ${CAMELOT_MUSICAL_KEYS[key]}`;
}

/**
 * Shortest signed distance around the 12-position wheel, in -6..+5.
 * 8A -> 9A is +1; 1A -> 12A is -1; 8A -> 2A is -6 (tritone).
 */
export function camelotSteps(from: CamelotKey, to: CamelotKey): number {
  const a = splitCamelotKey(from).number;
  const b = splitCamelotKey(to).number;
  return ((b - a + 6 + 12) % 12) - 6;
}

export function sameCamelotLetter(from: CamelotKey, to: CamelotKey): boolean {
  return from.slice(-1) === to.slice(-1);
}

export function isRelativeMajorMinor(from: CamelotKey, to: CamelotKey): boolean {
  return (
    splitCamelotKey(from).number === splitCamelotKey(to).number &&
    !sameCamelotLetter(from, to)
  );
}

export interface HarmonicRelationInfo {
  relation: HarmonicRelation;
  score: number;
  label: string;
  warning: string | null;
}

/**
 * Classify the harmonic relationship between two Camelot keys and assign a
 * deterministic 0..100 compatibility score.
 */
export function harmonicRelation(
  from: CamelotKey,
  to: CamelotKey,
): HarmonicRelationInfo {
  const steps = camelotSteps(from, to);
  const absoluteSteps = Math.abs(steps);
  const sameLetter = sameCamelotLetter(from, to);
  const fromNumber = splitCamelotKey(from).number;
  const toNumber = splitCamelotKey(to).number;

  if (from === to) {
    return {
      relation: "same-key",
      score: 100,
      label: "Same key",
      warning: null,
    };
  }

  if (fromNumber === toNumber && !sameLetter) {
    return {
      relation: "relative",
      score: 90,
      label: "Relative major/minor",
      warning: null,
    };
  }

  if (absoluteSteps === 1 && sameLetter) {
    const direction = steps > 0 ? "+1" : "-1";
    return {
      relation: "adjacent",
      score: 94,
      label: `Adjacent ${direction} Camelot`,
      warning: null,
    };
  }

  if (absoluteSteps === 1 && !sameLetter) {
    return {
      relation: "diagonal",
      score: 78,
      label: `Diagonal ${steps > 0 ? "+1" : "-1"} (mood shift)`,
      warning: null,
    };
  }

  if (absoluteSteps === 2 && sameLetter) {
    return {
      relation: "two-step",
      score: 72,
      label: `+/-2 energy step (${steps > 0 ? "+2" : "-2"} Camelot)`,
      warning: null,
    };
  }

  if (absoluteSteps === 2 && !sameLetter) {
    return {
      relation: "diagonal",
      score: 52,
      label: `Diagonal ${steps > 0 ? "+2" : "-2"} (intentional jump)`,
      warning: "Two-step diagonal jump — verify the mood change by ear.",
    };
  }

  if (absoluteSteps === 3) {
    return {
      relation: "three-step",
      score: 48,
      label: `${steps > 0 ? "+3" : "-3"} Camelot step`,
      warning: "Three-step key move — possible melodic clash.",
    };
  }

  if (absoluteSteps === 6) {
    return {
      relation: "tritone",
      score: 16,
      label: "Tritone clash (6 steps)",
      warning: "Tritone clash — mix through a breakdown, percussion layer, or EQ cut.",
    };
  }

  if (absoluteSteps === 4 || absoluteSteps === 5) {
    return {
      relation: "distant",
      score: 34,
      label: `${steps > 0 ? "+" : ""}${steps} Camelot steps (distant)`,
      warning: "Distant key relation — use a short, filtered blend.",
    };
  }

  return {
    relation: "distant",
    score: 44,
    label: sameLetter ? "Compatible-ish wheel move" : "Cross-wheel jump",
    warning: null,
  };
}

export function evaluateHarmony(
  from: CamelotKey,
  to: CamelotKey,
): HarmonicEvaluation {
  const info = harmonicRelation(from, to);
  return {
    score: info.score,
    relation: info.relation,
    steps: camelotSteps(from, to),
    sameLetter: sameCamelotLetter(from, to),
    label: info.label,
    warning: info.warning,
  };
}
