import { describe, expect, it } from "vitest";
import { analyseSetlist, DEFAULT_SCORING_SETTINGS, evaluateTransition, normaliseWeights } from "../scoring";
import { sanitiseTrack } from "../tracks";
import type { Setlist, Track } from "../types";

function track(overrides: Partial<Parameters<typeof sanitiseTrack>[0]> = {}): Track {
  return sanitiseTrack({
    id: "track-a",
    title: "Test Track",
    artist: "Tester",
    bpm: 124,
    key: "8A",
    energy: 5,
    durationSec: 300,
    cueInSec: 0,
    cueOutSec: null,
    ...overrides,
  });
}

const baseContext = {
  settings: DEFAULT_SCORING_SETTINGS,
  targetEnergy: 6,
  previousTargetEnergy: 5,
  arcLabel: "Build",
};

describe("transition scoring", () => {
  it("rewards same/adjacent keys, tight tempo, and aligned energy", () => {
    const result = evaluateTransition(
      track({ id: "a", key: "8A", bpm: 124, energy: 5 }),
      track({ id: "b", key: "9A", bpm: 125.5, energy: 6 }),
      baseContext,
    );
    expect(result.harmonic.relation).toBe("adjacent");
    expect(result.total).toBeGreaterThan(92);
    expect(result.summary).toContain("8A -> 9A (+1 Camelot)");
    expect(result.summary).toContain("+1.5 BPM");
    expect(result.summary).toContain("Build");
    expect(result.warnings).toHaveLength(0);
  });

  it("penalises tritone clashes and attaches warnings", () => {
    const result = evaluateTransition(
      track({ id: "a", key: "8A" }),
      track({ id: "b", key: "2A" }),
      baseContext,
    );
    expect(result.harmonic.relation).toBe("tritone");
    expect(result.harmonic.warning).toContain("Tritone");
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.total).toBeLessThan(75);
  });

  it("penalises tempo clashes independently of harmony", () => {
    const result = evaluateTransition(
      track({ id: "a", key: "8A", bpm: 118 }),
      track({ id: "b", key: "8A", bpm: 134 }),
      baseContext,
    );
    expect(result.tempo.mode).toBe("clash");
    expect(result.tempo.warning).toContain("Tempo clash");
    expect(result.total).toBeLessThan(68);
  });

  it("normalises arbitrary weights", () => {
    const weights = normaliseWeights({
      ...DEFAULT_SCORING_SETTINGS,
      harmonicWeight: 2,
      bpmWeight: 1,
      energyWeight: 1,
    });
    expect(weights.harmonic).toBe(0.5);
    expect(weights.bpm + weights.energy + weights.harmonic).toBeCloseTo(1);
  });

  it("falls back to equal weights at zero", () => {
    const weights = normaliseWeights({
      ...DEFAULT_SCORING_SETTINGS,
      harmonicWeight: 0,
      bpmWeight: 0,
      energyWeight: 0,
    });
    expect(weights.harmonic).toBeCloseTo(1 / 3);
  });
});

describe("setlist analysis", () => {
  it("computes runtime, arc fit, and the weakest transition", () => {
    const tracks = [
      track({ id: "a", title: "One", energy: 2, cueInSec: 10, cueOutSec: 290 }),
      track({ id: "b", title: "Two", energy: 3, key: "9A", bpm: 125 }),
      track({ id: "c", title: "Three", energy: 8, key: "2A", bpm: 134 }),
    ];
    const map = new Map(tracks.map((entry) => [entry.id, entry]));
    const setlist: Setlist = {
      id: "set",
      name: "Test",
      trackIds: ["a", "b", "c"],
      curve: "warmup-peak-cooldown",
      customTargets: [],
      createdAt: new Date(0).toISOString(),
      updatedAt: new Date(0).toISOString(),
    };
    const analysis = analyseSetlist(setlist, map, DEFAULT_SCORING_SETTINGS);
    expect(analysis.slots).toHaveLength(3);
    expect(analysis.slots[0]?.transition).toBeNull();
    expect(analysis.slots[2]?.transition).not.toBeNull();
    expect(analysis.stats.trackCount).toBe(3);
    expect(analysis.stats.totalRuntimeSec).toBe(280 + 300 + 300);
    expect(analysis.stats.weakestTransitionIndex).toBe(2);
    expect(analysis.stats.overallScore).toBeGreaterThan(0);
    expect(analysis.stats.overallScore).toBeLessThanOrEqual(100);
  });

  it("ignores missing tracks safely", () => {
    const setlist: Setlist = {
      id: "set",
      name: "Test",
      trackIds: ["missing"],
      curve: "steady-build",
      customTargets: [],
      createdAt: new Date(0).toISOString(),
      updatedAt: new Date(0).toISOString(),
    };
    const analysis = analyseSetlist(setlist, new Map(), DEFAULT_SCORING_SETTINGS);
    expect(analysis.slots).toHaveLength(0);
    expect(analysis.stats.overallScore).toBe(0);
  });
});
