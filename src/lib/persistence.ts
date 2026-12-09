import { clamp } from "./bpm";
import { isCamelotKey } from "./camelot";
import {
  createDefaultCrate,
  createDefaultSetlist,
  DEFAULT_CRATE_ID,
  DEFAULT_SETLIST_ID,
} from "./defaults";
import { sanitiseTrack } from "./tracks";
import type {
  AnalysisCacheEntry,
  Crate,
  EnergyCurveId,
  PlannerState,
  ScoringSettings,
  Setlist,
  Track,
  TrackSource,
} from "./types";
import { ENERGY_CURVES, TRACK_SOURCES } from "./types";

export const STORAGE_KEY = "setlist-arc-planner.state.v1";
export const SCHEMA_VERSION = 1;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeString(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim().slice(0, 240)
    : fallback;
}

function safeIsoDate(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? fallback : new Date(timestamp).toISOString();
}

export function createDefaultState(now = new Date().toISOString()): PlannerState {
  return {
    schemaVersion: SCHEMA_VERSION,
    crates: [createDefaultCrate(now)],
    activeCrateId: DEFAULT_CRATE_ID,
    setlists: [createDefaultSetlist(now)],
    activeSetlistId: DEFAULT_SETLIST_ID,
    settings: {
      harmonicWeight: 45,
      bpmWeight: 30,
      energyWeight: 25,
      bpmTolerance: 4,
      allowHalfDoubleTime: true,
    },
    analysisCache: {},
    updatedAt: now,
  };
}

function parseTrack(value: unknown): Track | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || value.id.length === 0) return null;
  const source: TrackSource | undefined = TRACK_SOURCES.find(
    (candidate) => candidate === value.source,
  );
  return sanitiseTrack({
    id: value.id,
    title: typeof value.title === "string" ? value.title : undefined,
    artist: typeof value.artist === "string" ? value.artist : undefined,
    bpm: typeof value.bpm === "number" ? value.bpm : undefined,
    key: typeof value.key === "string" ? value.key : undefined,
    energy: typeof value.energy === "number" ? value.energy : undefined,
    durationSec: typeof value.durationSec === "number" ? value.durationSec : undefined,
    cueInSec: typeof value.cueInSec === "number" ? value.cueInSec : undefined,
    cueOutSec: typeof value.cueOutSec === "number" ? value.cueOutSec : null,
    locked: value.locked === true,
    notes: typeof value.notes === "string" ? value.notes : "",
    source,
    fileFingerprint:
      typeof value.fileFingerprint === "string" ? value.fileFingerprint : undefined,
  });
}

function parseCrate(value: unknown, now: string): Crate | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || value.id.length === 0) return null;
  const tracks = Array.isArray(value.tracks)
    ? value.tracks
        .map(parseTrack)
        .filter((track): track is Track => track !== null)
    : [];
  const seen = new Set<string>();
  const uniqueTracks = tracks.filter((track) => {
    if (seen.has(track.id)) return false;
    seen.add(track.id);
    return true;
  });
  return {
    id: value.id,
    name: safeString(value.name, "Untitled crate"),
    sourceLabel: safeString(value.sourceLabel, "Local files"),
    tracks: uniqueTracks,
    createdAt: safeIsoDate(value.createdAt, now),
    updatedAt: safeIsoDate(value.updatedAt, now),
  };
}

function isEnergyCurve(value: unknown): value is EnergyCurveId {
  return typeof value === "string" && (ENERGY_CURVES as readonly string[]).includes(value);
}

function parseSetlist(value: unknown, now: string): Setlist | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || value.id.length === 0) return null;
  const rawTrackIds = Array.isArray(value.trackIds)
    ? value.trackIds.filter((id): id is string => typeof id === "string")
    : [];
  const seen = new Set<string>();
  const trackIds = rawTrackIds.filter((id) => {
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  const customTargets = Array.isArray(value.customTargets)
    ? value.customTargets
        .filter((target): target is number => typeof target === "number" && Number.isFinite(target))
        .slice(0, trackIds.length)
        .map((target) => Math.round(clamp(target, 1, 10) * 10) / 10)
    : [];
  return {
    id: value.id,
    name: safeString(value.name, "Untitled setlist"),
    trackIds,
    curve: isEnergyCurve(value.curve) ? value.curve : "warmup-peak-cooldown",
    customTargets,
    createdAt: safeIsoDate(value.createdAt, now),
    updatedAt: safeIsoDate(value.updatedAt, now),
  };
}

function parseSettings(value: unknown): ScoringSettings {
  const defaults = createDefaultState().settings;
  if (!isRecord(value)) return defaults;
  const num = (input: unknown, fallback: number): number =>
    typeof input === "number" && Number.isFinite(input) ? input : fallback;
  return {
    harmonicWeight: clamp(num(value.harmonicWeight, defaults.harmonicWeight), 0, 100),
    bpmWeight: clamp(num(value.bpmWeight, defaults.bpmWeight), 0, 100),
    energyWeight: clamp(num(value.energyWeight, defaults.energyWeight), 0, 100),
    bpmTolerance: Math.round(clamp(num(value.bpmTolerance, defaults.bpmTolerance), 0.25, 20) * 10) / 10,
    allowHalfDoubleTime:
      typeof value.allowHalfDoubleTime === "boolean"
        ? value.allowHalfDoubleTime
        : defaults.allowHalfDoubleTime,
  };
}

function parseAnalysisCache(value: unknown): Record<string, AnalysisCacheEntry> {
  const result: Record<string, AnalysisCacheEntry> = {};
  if (!isRecord(value)) return result;
  for (const [fingerprint, entry] of Object.entries(value)) {
    if (!isRecord(entry)) continue;
    if (
      typeof entry.bpm !== "number" ||
      !Number.isFinite(entry.bpm) ||
      typeof entry.key !== "string" ||
      !isCamelotKey(entry.key) ||
      typeof entry.durationSec !== "number" ||
      !Number.isFinite(entry.durationSec) ||
      entry.durationSec <= 0
    ) {
      continue;
    }
    result[fingerprint.slice(0, 500)] = {
      bpm: entry.bpm,
      key: entry.key,
      durationSec: entry.durationSec,
      engine: safeString(entry.engine, "unknown"),
      analyzedAt: safeIsoDate(entry.analyzedAt, new Date().toISOString()),
    };
  }
  return result;
}

/** Parse unknown persisted JSON into a trustworthy, clamped state object. */
export function parsePersistedState(raw: unknown): PlannerState | null {
  if (!isRecord(raw)) return null;
  if (raw.schemaVersion !== SCHEMA_VERSION) return null;
  const now = new Date().toISOString();
  const crates = Array.isArray(raw.crates)
    ? raw.crates.map((crate) => parseCrate(crate, now)).filter((crate): crate is Crate => crate !== null)
    : [];
  const setlists = Array.isArray(raw.setlists)
    ? raw.setlists
        .map((setlist) => parseSetlist(setlist, now))
        .filter((setlist): setlist is Setlist => setlist !== null)
    : [];

  if (crates.length === 0) return null;

  const activeCrateId =
    typeof raw.activeCrateId === "string" &&
    crates.some((crate) => crate.id === raw.activeCrateId)
      ? raw.activeCrateId
      : crates[0]?.id ?? DEFAULT_CRATE_ID;

  const setlistFallback = createDefaultSetlist(now);
  const safeSetlists = setlists.length > 0 ? setlists : [setlistFallback];
  const activeSetlistId =
    typeof raw.activeSetlistId === "string" &&
    safeSetlists.some((setlist) => setlist.id === raw.activeSetlistId)
      ? raw.activeSetlistId
      : safeSetlists[0]?.id ?? setlistFallback.id;

  return {
    schemaVersion: SCHEMA_VERSION,
    crates,
    activeCrateId,
    setlists: safeSetlists,
    activeSetlistId,
    settings: parseSettings(raw.settings),
    analysisCache: parseAnalysisCache(raw.analysisCache),
    updatedAt: safeIsoDate(raw.updatedAt, now),
  };
}

export function serialiseState(state: PlannerState): string {
  return JSON.stringify(state);
}

export function loadPlannerState(storage: StorageLike | null | undefined): PlannerState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return parsePersistedState(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** Returns false instead of throwing on quota/privacy-mode errors. */
export function savePlannerState(
  storage: StorageLike | null | undefined,
  state: PlannerState,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, serialiseState(state));
    return true;
  } catch {
    return false;
  }
}

export function clearPlannerState(storage: StorageLike | null | undefined): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function allTracksById(state: PlannerState): Map<string, Track> {
  const map = new Map<string, Track>();
  for (const crate of state.crates) {
    for (const track of crate.tracks) {
      map.set(track.id, track);
    }
  }
  return map;
}
