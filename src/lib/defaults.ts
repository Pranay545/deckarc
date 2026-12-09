import type { Crate, Setlist } from "@/lib/types";

export const DEFAULT_CRATE_ID = "crate-my-tracks";
export const DEFAULT_SETLIST_ID = "setlist-main";

export function createDefaultCrate(now = new Date().toISOString()): Crate {
  return {
    id: DEFAULT_CRATE_ID,
    name: "My Crate",
    sourceLabel: "Drop audio files or select a folder",
    tracks: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function createDefaultSetlist(now = new Date().toISOString()): Setlist {
  return {
    id: DEFAULT_SETLIST_ID,
    name: "Untitled Setlist",
    trackIds: [],
    curve: "warmup-peak-cooldown",
    customTargets: [],
    createdAt: now,
    updatedAt: now,
  };
}
