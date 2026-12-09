import { describe, expect, it } from "vitest";
import {
  buildCsv,
  buildCueSheet,
  buildExportBundle,
  buildMarkdownNotes,
  buildTimeline,
  escapeCsvField,
} from "../export";
import { analyseSetlist, DEFAULT_SCORING_SETTINGS } from "../scoring";
import { sanitiseTrack } from "../tracks";
import type { Setlist, Track } from "../types";

const generatedAt = new Date("2026-03-04T12:00:00.000Z");

function fixture(): {
  setlist: Setlist;
  tracks: Track[];
  analysis: ReturnType<typeof analyseSetlist>;
} {
  const tracks = [
    sanitiseTrack({
      id: "a",
      title: 'First, "Track"',
      artist: "Artist One",
      bpm: 124,
      key: "8A",
      energy: 4,
      durationSec: 300,
      cueInSec: 8,
      cueOutSec: 290,
      notes: "Mix under the vocal.\nSecond line.",
      source: "manual",
    }),
    sanitiseTrack({
      id: "b",
      title: "Second Track",
      artist: "Artist Two",
      bpm: 125.5,
      key: "9A",
      energy: 6,
      durationSec: 240,
      cueInSec: 0,
      cueOutSec: null,
      notes: "",
      source: "manual",
    }),
  ];
  const setlist: Setlist = {
    id: "set",
    name: "Friday / Peak",
    trackIds: tracks.map((track) => track.id),
    curve: "warmup-peak-cooldown",
    customTargets: [],
    createdAt: generatedAt.toISOString(),
    updatedAt: generatedAt.toISOString(),
  };
  const analysis = analyseSetlist(
    setlist,
    new Map(tracks.map((track) => [track.id, track])),
    DEFAULT_SCORING_SETTINGS,
  );
  return { setlist, tracks, analysis };
}

describe("timeline", () => {
  it("accumulates cue-adjusted playable durations", () => {
    const { analysis } = fixture();
    const timeline = buildTimeline(analysis);
    expect(timeline[0]).toMatchObject({ startSec: 0, endSec: 282 });
    expect(timeline[1]).toMatchObject({ startSec: 282, endSec: 522 });
  });
});

describe("markdown export", () => {
  it("contains the arc, tracks, and transition reasons", () => {
    const { setlist, analysis } = fixture();
    const markdown = buildMarkdownNotes(setlist, analysis, DEFAULT_SCORING_SETTINGS, generatedAt);
    expect(markdown).toContain("# Friday / Peak");
    expect(markdown).toContain("First, \"Track\"");
    expect(markdown).toContain("8A -> 9A (+1 Camelot)");
    expect(markdown).toContain("Warm-up → Peak → Cool-down");
    expect(markdown).toContain("Verify every cue");
    expect(markdown).toContain("Second line.");
  });
});

describe("cue sheet export", () => {
  it("contains cue points, BPM, key, and transition score", () => {
    const { setlist, analysis } = fixture();
    const cue = buildCueSheet(setlist, analysis, DEFAULT_SCORING_SETTINGS, generatedAt);
    expect(cue).toContain("CUE IN 0:08");
    expect(cue).toMatch(/BPM\s+124/);
    expect(cue).toContain("KEY 9A");
    expect(cue).toContain("TRANSITION");
    expect(cue).toContain("NOTES: Mix under the vocal. Second line.");
    expect(cue).toContain("TRANSITION  —  (set opener)");
  });
});

describe("CSV export", () => {
  it("escapes quotes, commas, newlines, and spreadsheet formulas", () => {
    expect(escapeCsvField('A, "B"\nC')).toBe('"A, ""B""\nC"');
    expect(escapeCsvField("=SUM(A1:A2)")).toBe(`"'=SUM(A1:A2)"`);
    expect(escapeCsvField(-12.5)).toBe("-12.5");
    expect(escapeCsvField(null)).toBe("");
  });

  it("emits one header and one row per track", () => {
    const { setlist, analysis } = fixture();
    const csv = buildCsv(setlist, analysis, DEFAULT_SCORING_SETTINGS, generatedAt);
    const lines = csv.trimEnd().split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('"transition_score"');
    expect(lines[1]).toContain('"First, ""Track"""');
    expect(lines[2]).toContain('"9A"');
  });
});

describe("export bundle", () => {
  it("builds deterministic filenames", () => {
    const { setlist, analysis } = fixture();
    const bundle = buildExportBundle(setlist, analysis, DEFAULT_SCORING_SETTINGS, generatedAt);
    expect(bundle.filenameBase).toBe("friday-peak-2026-03-04");
    expect(bundle.markdown.length).toBeGreaterThan(100);
    expect(bundle.cueSheet.length).toBeGreaterThan(100);
    expect(bundle.csv.length).toBeGreaterThan(100);
  });
});
