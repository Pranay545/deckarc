import { describe, expect, it } from "vitest";
import {
  allTracksById,
  clearPlannerState,
  createDefaultState,
  loadPlannerState,
  savePlannerState,
  STORAGE_KEY,
} from "@/lib/persistence";
import { createDefaultCrate } from "@/lib/defaults";
import { sanitiseTrack } from "@/lib/tracks";
import type { PlannerState } from "@/lib/types";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => {
      map.clear();
    },
    get length() {
      return map.size;
    },
    key: (index: number) => Array.from(map.keys())[index] ?? null,
  };
}

function crateWithTrack(now = "2026-01-01T00:00:00.000Z") {
  const crate = createDefaultCrate(now);
  const track = sanitiseTrack({
    id: "t-1",
    title: "Custom Track",
    artist: "DJ",
    bpm: 126,
    key: "8A",
    energy: 7,
    durationSec: 300,
    source: "local-file",
    fileFingerprint: "custom-track.mp3:123:1700000000000",
  });
  return { ...crate, tracks: [track] };
}

describe("default state", () => {
  it("ships an empty crate and setlist with no preset tracks", () => {
    const state = createDefaultState("2026-01-01T00:00:00.000Z");
    expect(state.crates.length).toBe(1);
    expect(state.crates[0]?.tracks.length).toBe(0);
    expect(state.setlists[0]?.name).toBe("Untitled Setlist");
    expect(state.setlists[0]?.trackIds.length).toBe(0);
    expect(allTracksById(state).size).toBe(0);
  });
});

describe("persistence", () => {
  it("round-trips a valid state", () => {
    const storage = memoryStorage();
    const crate = crateWithTrack();
    const base = createDefaultState("2026-01-01T00:00:00.000Z");
    const state: PlannerState = {
      ...base,
      crates: [crate],
      activeCrateId: crate.id,
      setlists: [
        {
          ...base.setlists[0]!,
          trackIds: crate.tracks.map((track) => track.id),
        },
      ],
    };
    expect(savePlannerState(storage, state)).toBe(true);
    const loaded = loadPlannerState(storage);
    expect(loaded).not.toBeNull();
    expect(loaded?.crates[0]?.tracks.length).toBe(1);
    expect(loaded?.setlists[0]?.name).toBe("Untitled Setlist");
    expect(loaded?.settings.bpmTolerance).toBe(4);
  });

  it("returns null for corrupt JSON and unsupported versions", () => {
    const storage = memoryStorage();
    storage.setItem(STORAGE_KEY, "{not json");
    expect(loadPlannerState(storage)).toBeNull();

    const wrongVersion = { ...createDefaultState(), schemaVersion: 999 };
    storage.setItem(STORAGE_KEY, JSON.stringify(wrongVersion));
    expect(loadPlannerState(storage)).toBeNull();
  });

  it("clamps hostile persisted values", () => {
    const storage = memoryStorage();
    const crate = crateWithTrack();
    const raw = {
      ...createDefaultState(),
      crates: [crate],
      activeCrateId: crate.id,
      settings: {
        harmonicWeight: -50,
        bpmWeight: 9999,
        energyWeight: Number.NaN,
        bpmTolerance: 500,
        allowHalfDoubleTime: "yes",
      },
    } as unknown as Record<string, unknown>;
    const crates = raw.crates as Array<Record<string, unknown>>;
    const tracks = crates[0]?.tracks as Array<Record<string, unknown>>;
    const first = tracks[0]!;
    first.bpm = 900;
    first.energy = -12;
    first.key = "99Z";

    storage.setItem(STORAGE_KEY, JSON.stringify(raw));
    const loaded = loadPlannerState(storage);
    expect(loaded).not.toBeNull();
    const loadedTrack = loaded!.crates[0]!.tracks[0]!;
    expect(loadedTrack.bpm).toBe(300);
    expect(loadedTrack.energy).toBe(1);
    expect(loadedTrack.key).toBe("8A");
    expect(loaded!.settings.bpmTolerance).toBe(20);
    expect(loaded!.settings.allowHalfDoubleTime).toBe(true);
  });

  it("returns false instead of throwing when storage is unavailable or full", () => {
    const broken: Storage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("denied");
      },
      clear: () => undefined,
      length: 0,
      key: () => null,
    };
    expect(loadPlannerState(broken)).toBeNull();
    expect(savePlannerState(broken, createDefaultState())).toBe(false);
  });

  it("clears persisted state safely", () => {
    const storage = memoryStorage();
    savePlannerState(storage, createDefaultState());
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
    clearPlannerState(storage);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("migrates legacy sample tracks into empty user-owned data", () => {
    const storage = memoryStorage();
    const raw = {
      ...createDefaultState("2026-01-01T00:00:00.000Z"),
      crates: [
        {
          id: "crate-demo-house",
          name: "House Demo Crate",
          sourceLabel: "Built-in demo (1 track)",
          tracks: [
            {
              id: "demo-track-1",
              title: "Solaris Drift",
              artist: "Kaito Vance",
              bpm: 121,
              key: "8A",
              energy: 3,
              durationSec: 342,
              cueInSec: 16,
              cueOutSec: 318,
              locked: false,
              notes: "Warm opener",
              source: "sample",
            },
          ],
        },
      ],
      activeCrateId: "crate-demo-house",
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(raw));
    const loaded = loadPlannerState(storage);
    expect(loaded).not.toBeNull();
    expect(loaded!.crates[0]!.tracks[0]!.source).toBe("manual");
  });
});
