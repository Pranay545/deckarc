import {
  clamp,
  clampBpm,
  clampDurationSec,
  clampEnergy,
  MAX_TRACK_DURATION_SEC,
} from "./bpm";
import { isCamelotKey } from "./camelot";
import type { Track, TrackSource } from "./types";
import { TRACK_SOURCES } from "./types";

export interface TrackInput {
  id: string;
  title?: string;
  artist?: string;
  bpm?: number;
  key?: string;
  energy?: number;
  durationSec?: number;
  cueInSec?: number;
  cueOutSec?: number | null;
  locked?: boolean;
  notes?: string;
  source?: TrackSource;
  fileFingerprint?: string;
}

export function cleanText(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const cleaned = value.replace(/\s+/g, " ").trim();
  return cleaned.length > 0 ? cleaned.slice(0, 240) : fallback;
}

/** Clamp and validate every mutable field. Safe to call on persisted or user input. */
export function sanitiseTrack(input: TrackInput): Track {
  const durationSec = clampDurationSec(
    typeof input.durationSec === "number" ? input.durationSec : 300,
  );
  const cueInRaw =
    typeof input.cueInSec === "number" && Number.isFinite(input.cueInSec)
      ? input.cueInSec
      : 0;
  const cueInSec = Math.round(clamp(cueInRaw, 0, Math.max(0, durationSec - 1)) * 10) / 10;

  let cueOutSec: number | null = null;
  if (
    typeof input.cueOutSec === "number" &&
    Number.isFinite(input.cueOutSec) &&
    input.cueOutSec > cueInSec
  ) {
    cueOutSec = Math.round(clamp(input.cueOutSec, cueInSec, durationSec) * 10) / 10;
    if (cueOutSec - cueInSec < 1) cueOutSec = null;
  }

  const key =
    typeof input.key === "string" && isCamelotKey(input.key.toUpperCase())
      ? input.key.toUpperCase()
      : "8A";

  const source: TrackSource =
    input.source && TRACK_SOURCES.includes(input.source) ? input.source : "manual";

  const track: Track = {
    id: cleanText(input.id, `track-${Date.now()}`),
    title: cleanText(input.title, "Untitled track"),
    artist: cleanText(input.artist, "Unknown artist"),
    bpm: clampBpm(typeof input.bpm === "number" ? input.bpm : 120),
    key: key as Track["key"],
    energy: clampEnergy(typeof input.energy === "number" ? input.energy : 5),
    durationSec,
    cueInSec,
    cueOutSec,
    locked: input.locked === true,
    notes: typeof input.notes === "string" ? input.notes.slice(0, 2000) : "",
    source,
  };

  if (typeof input.fileFingerprint === "string" && input.fileFingerprint.length > 0) {
    track.fileFingerprint = input.fileFingerprint.slice(0, 500);
  }

  return track;
}

/** Audible length of the track between its cue points. */
export function playableDurationSec(track: Track): number {
  const end = track.cueOutSec ?? track.durationSec;
  return Math.max(0, Math.min(end, track.durationSec) - track.cueInSec);
}

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

export function formatDurationLong(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0m";
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

/** Convert a seconds offset into an absolute hh:mm:ss cue timestamp. */
export function formatCueTimestamp(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const millis = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(
    secs,
  ).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
}

export function createManualTrack(input: TrackInput): Track {
  return sanitiseTrack({ ...input, source: "manual" });
}

export function isTrackOrderUnique(trackIds: string[]): boolean {
  return new Set(trackIds).size === trackIds.length;
}

export function clampCueOut(
  cueOutSec: number | null,
  cueInSec: number,
  durationSec: number,
): number | null {
  if (cueOutSec === null || !Number.isFinite(cueOutSec)) return null;
  if (cueOutSec <= cueInSec) return null;
  return Math.round(clamp(cueOutSec, cueInSec, Math.min(durationSec, MAX_TRACK_DURATION_SEC)) * 10) / 10;
}
