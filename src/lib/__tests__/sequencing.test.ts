import { describe, expect, it } from "vitest";
import { autoArrangeSetlist, suggestNextTracks } from "../sequencing";
import { DEFAULT_SCORING_SETTINGS, scoreArrangement } from "../scoring";
import { sanitiseTrack } from "../tracks";
import type { Setlist, Track } from "../types";

function makeTracks(): Track[] {
  return [
    sanitiseTrack({ id: "a", title: "A", artist: "X", bpm: 120, key: "8A", energy: 3, durationSec: 300, source: "manual" }),
    sanitiseTrack({ id: "b", title: "B", artist: "X", bpm: 121, key: "9A", energy: 4, durationSec: 300, source: "manual" }),
    sanitiseTrack({ id: "c", title: "C", artist: "X", bpm: 122, key: "9B", energy: 5, durationSec: 300, source: "manual" }),
    sanitiseTrack({ id: "d", title: "D", artist: "X", bpm: 123, key: "10B", energy: 6, durationSec: 300, source: "manual" }),
    sanitiseTrack({ id: "e", title: "E", artist: "X", bpm: 124, key: "10A", energy: 7, durationSec: 300, source: "manual" }),
    sanitiseTrack({ id: "f", title: "F", artist: "X", bpm: 132, key: "2A", energy: 9, durationSec: 300, source: "manual" }),
  ];
}

function setlist(trackIds: string[], curve: Setlist["curve"] = "steady-build"): Setlist {
  return {
    id: "set",
    name: "Test",
    trackIds,
    curve,
    customTargets: [],
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString(),
  };
}

describe("auto-arrange", () => {
  it("keeps locked tracks at their exact positions", () => {
    const tracks = makeTracks();
    const map = new Map(tracks.map((track) => [track.id, track]));
    tracks[0]!.locked = true;
    tracks[2]!.locked = true;
    const current = setlist(["a", "f", "c", "b", "e", "d"]);
    const result = autoArrangeSetlist(current, map, DEFAULT_SCORING_SETTINGS);
    expect(result.trackIds[0]).toBe("a");
    expect(result.trackIds[2]).toBe("c");
    expect(result.trackIds).toHaveLength(6);
    expect(new Set(result.trackIds).size).toBe(6);
    expect(result.lockedCount).toBe(2);
  });

  it("improves or preserves the arrangement score", () => {
    const tracks = makeTracks();
    const map = new Map(tracks.map((track) => [track.id, track]));
    const current = setlist(["a", "d", "b", "f", "c", "e"]);
    const before = scoreArrangement(
      current.trackIds.map((id) => map.get(id)!),
      current,
      DEFAULT_SCORING_SETTINGS,
    );
    const result = autoArrangeSetlist(current, map, DEFAULT_SCORING_SETTINGS);
    const arrangedTracks = result.trackIds.map((id) => map.get(id)!);
    const after = scoreArrangement(arrangedTracks, current, DEFAULT_SCORING_SETTINGS);
    expect(after).toBeGreaterThanOrEqual(before);
    expect(result.movedCount).toBeGreaterThan(0);
  });
});

describe("next-track suggestions", () => {
  it("excludes tracks already in the setlist and ranks the best fit first", () => {
    const tracks = makeTracks();
    const map = new Map(tracks.map((track) => [track.id, track]));
    const current = setlist(["a", "b"]);
    const candidates = tracks;
    const suggestions = suggestNextTracks(current, map, candidates, DEFAULT_SCORING_SETTINGS, 4);
    expect(suggestions).toHaveLength(4);
    expect(suggestions.some((entry) => entry.track.id === "a")).toBe(false);
    expect(suggestions.some((entry) => entry.track.id === "b")).toBe(false);
    expect(suggestions[0]?.rankScore).toBeGreaterThanOrEqual(
      suggestions[1]?.rankScore ?? 0,
    );
    expect(suggestions[0]?.transition).not.toBeNull();
  });

  it("ranks by arc fit when the setlist is empty", () => {
    const tracks = makeTracks();
    const map = new Map(tracks.map((track) => [track.id, track]));
    const empty = setlist([]);
    const suggestions = suggestNextTracks(empty, map, tracks, DEFAULT_SCORING_SETTINGS, 2);
    expect(suggestions).toHaveLength(2);
    expect(suggestions[0]?.transition).toBeNull();
  });
});
