"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  analyseAudioFile,
  readAudioDuration,
  type AnalysisProgress,
} from "@/lib/audio-analysis";
import { clamp } from "@/lib/bpm";
import {
  createCustomTargets,
  energyTargetForSlot,
} from "@/lib/energy";
import {
  fileFingerprint,
  filterAudioFiles,
  parseTrackFileName,
  trackIdForFingerprint,
} from "@/lib/file-metadata";
import { createId } from "@/lib/ids";
import {
  allTracksById,
  clearPlannerState,
  createDefaultState,
  loadPlannerState,
  savePlannerState,
} from "@/lib/persistence";
import {
  createDefaultCrate,
  createDefaultSetlist,
} from "@/lib/defaults";
import {
  autoArrangeSetlist as runAutoArrange,
  suggestNextTracks as runSuggestNext,
} from "@/lib/sequencing";
import {
  analyseSetlist,
  DEFAULT_SCORING_SETTINGS,
  SCORING_PRESETS,
} from "@/lib/scoring";
import { sanitiseTrack } from "@/lib/tracks";
import type {
  AnalysisCacheEntry,
  AutoArrangeResult,
  Crate,
  EnergyCurveId,
  PlannerState,
  PreviewSource,
  ScoredCandidate,
  ScoringSettings,
  Setlist,
  Track,
} from "@/lib/types";

export type StorageStatus = "loading" | "saved" | "error" | "unavailable";

export interface ImportProgress {
  current: number;
  total: number;
  fileName: string;
  stage: AnalysisProgress["stage"] | "metadata" | "saving";
  progress: number;
}

export interface Notice {
  id: number;
  tone: "success" | "info" | "error";
  message: string;
}

export interface UsePlannerState {
  state: PlannerState;
  hydrated: boolean;
  storageStatus: StorageStatus;
  activeCrate: Crate;
  activeSetlist: Setlist;
  allTracks: Map<string, Track>;
  analysis: ReturnType<typeof analyseSetlist>;
  suggestions: ScoredCandidate[];
  previewSources: Record<string, PreviewSource>;
  importProgress: ImportProgress | null;
  notice: Notice | null;
  setNotice: (message: string, tone?: Notice["tone"]) => void;
  dismissNotice: () => void;
  importLocalFiles: (files: File[], label: string) => Promise<void>;
  addTrackToSetlist: (trackId: string) => void;
  replaceSetlistTrack: (index: number, trackId: string) => void;
  removeSetlistTrack: (index: number) => void;
  moveSetlistTrack: (index: number, direction: -1 | 1) => void;
  clearSetlist: () => void;
  updateTrack: (trackId: string, patch: Partial<Omit<Track, "id">>) => void;
  toggleTrackLock: (trackId: string) => void;
  removeTrack: (trackId: string) => void;
  setEnergyCurve: (curve: EnergyCurveId) => void;
  setCustomTarget: (index: number, value: number) => void;
  updateSettings: (patch: Partial<ScoringSettings>) => void;
  applyPreset: (presetId: string) => void;
  autoArrange: () => AutoArrangeResult | null;
  refreshSuggestions: (limit?: number) => ScoredCandidate[];
  setActiveCrate: (crateId: string) => void;
  createCrate: (name: string) => void;
  setActiveSetlist: (setlistId: string) => void;
  createSetlist: (name: string) => void;
  duplicateSetlist: () => void;
  renameSetlist: (name: string) => void;
  resetAll: () => void;
}

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function findCrate(state: PlannerState, id: string): Crate {
  return (
    state.crates.find((crate) => crate.id === id) ??
    state.crates[0] ??
    createDefaultCrate()
  );
}

function findSetlist(state: PlannerState, id: string): Setlist {
  return (
    state.setlists.find((setlist) => setlist.id === id) ??
    state.setlists[0] ??
    createDefaultSetlist()
  );
}

function updateSetlistById(
  state: PlannerState,
  setlistId: string,
  updater: (setlist: Setlist) => Setlist,
): PlannerState {
  const now = new Date().toISOString();
  return {
    ...state,
    setlists: state.setlists.map((setlist) =>
      setlist.id === setlistId
        ? { ...updater(setlist), updatedAt: now }
        : setlist,
    ),
    updatedAt: now,
  };
}

function padCustomTargets(targets: number[], total: number): number[] {
  if (targets.length >= total) return targets.slice(0, total);
  const defaults = createCustomTargets(total);
  return Array.from({ length: total }, (_, index) => targets[index] ?? defaults[index] ?? 6);
}

export function usePlannerState(): UsePlannerState {
  const [state, setState] = useState<PlannerState>(() => createDefaultState());
  const [hydrated, setHydrated] = useState(false);
  const [storageStatus, setStorageStatus] = useState<StorageStatus>("loading");
  const [previewSources, setPreviewSources] = useState<Record<string, PreviewSource>>({});
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null);
  const [notice, setNoticeState] = useState<Notice | null>(null);
  const stateRef = useRef(state);
  const previewRef = useRef(previewSources);
  const noticeIdRef = useRef(0);
  const mountedRef = useRef(true);

  stateRef.current = state;
  previewRef.current = previewSources;

  const setNotice = useCallback(
    (message: string, tone: Notice["tone"] = "info") => {
      noticeIdRef.current += 1;
      setNoticeState({ id: noticeIdRef.current, tone, message });
    },
    [],
  );
  const dismissNotice = useCallback(() => setNoticeState(null), []);

  const mutateState = useCallback(
    (updater: (previous: PlannerState) => PlannerState) => {
      setState((previous) => {
        const next = updater(previous);
        return next.updatedAt === previous.updatedAt
          ? { ...next, updatedAt: new Date().toISOString() }
          : next;
      });
    },
    [],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const storage = getStorage();
    if (!storage) {
      setStorageStatus("unavailable");
      setHydrated(true);
      return;
    }
    const loaded = loadPlannerState(storage);
    if (loaded) setState(loaded);
    setHydrated(true);
    setStorageStatus("saved");
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const storage = getStorage();
    if (!storage) {
      setStorageStatus("unavailable");
      return;
    }
    const timer = window.setTimeout(() => {
      const ok = savePlannerState(storage, stateRef.current);
      setStorageStatus(ok ? "saved" : "error");
    }, 350);
    return () => window.clearTimeout(timer);
  }, [state, hydrated]);

  useEffect(() => {
    return () => {
      for (const source of Object.values(previewRef.current)) {
        URL.revokeObjectURL(source.url);
      }
      previewRef.current = {};
    };
  }, []);

  const activeCrate = useMemo(
    () => findCrate(state, state.activeCrateId),
    [state],
  );
  const activeSetlist = useMemo(
    () => findSetlist(state, state.activeSetlistId),
    [state],
  );
  const allTracks = useMemo(() => allTracksById(state), [state]);
  const analysis = useMemo(
    () => analyseSetlist(activeSetlist, allTracks, state.settings),
    [activeSetlist, allTracks, state.settings],
  );
  const suggestions = useMemo(
    () =>
      runSuggestNext(
        activeSetlist,
        allTracks,
        activeCrate.tracks,
        state.settings,
        6,
      ),
    [activeSetlist, allTracks, activeCrate.tracks, state.settings],
  );

  const importLocalFiles = useCallback(
    async (inputFiles: File[], label: string): Promise<void> => {
      const files = filterAudioFiles(inputFiles);
      if (files.length === 0) {
        setNotice("No supported audio files found. Use mp3, wav, flac, m4a, or ogg.", "error");
        return;
      }

      const current = stateRef.current;
      const targetCrate = findCrate(current, current.activeCrateId);

      const existingByFingerprint = new Map<string, Track>();
      const existingIds = new Set<string>();
      for (const crate of current.crates) {
        for (const track of crate.tracks) {
          if (track.fileFingerprint) existingByFingerprint.set(track.fileFingerprint, track);
          existingIds.add(track.id);
        }
      }

      const analysisCache: Record<string, AnalysisCacheEntry> = {
        ...current.analysisCache,
      };
      const newTracks: Track[] = [];
      const previews: Record<string, PreviewSource> = {};
      let reused = 0;
      let fallbacks = 0;

      try {
        for (let index = 0; index < files.length; index += 1) {
          const file = files[index];
          if (!file) continue;
          const fingerprint = fileFingerprint(file);
          const existing = existingByFingerprint.get(fingerprint);
          const objectUrl = URL.createObjectURL(file);
          const fallbackId = trackIdForFingerprint(fingerprint);
          const trackId =
            existing?.id ??
            (existingIds.has(fallbackId) ? createId("local") : fallbackId);

          previews[trackId] = {
            trackId,
            url: objectUrl,
            fileName: file.name,
          };

          if (existing) {
            reused += 1;
            setImportProgress({
              current: index + 1,
              total: files.length,
              fileName: file.name,
              stage: "metadata",
              progress: (index + 1) / files.length,
            });
            continue;
          }

          setImportProgress({
            current: index + 1,
            total: files.length,
            fileName: file.name,
            stage: "metadata",
            progress: index / files.length,
          });

          let cached = analysisCache[fingerprint];
          if (!cached) {
            try {
              const result = await analyseAudioFile(file, (update) => {
                if (!mountedRef.current) return;
                setImportProgress({
                  current: index + 1,
                  total: files.length,
                  fileName: file.name,
                  stage: update.stage,
                  progress: (index + update.progress) / files.length,
                });
              });
              cached = {
                bpm: result.bpm,
                key: result.key,
                durationSec: result.durationSec,
                engine: result.engine,
                analyzedAt: new Date().toISOString(),
              };
              analysisCache[fingerprint] = cached;
            } catch {
              fallbacks += 1;
            }
          }

          const parsed = parseTrackFileName(file.name);
          const duration =
            cached?.durationSec ??
            (await readAudioDuration(objectUrl)) ??
            300;
          const noteParts: string[] = [];
          if (!cached) {
            noteParts.push(
              "Audio analysis unavailable; BPM/key are filename estimates. Verify by ear.",
            );
          } else if (!parsed.bpm || !parsed.key) {
            noteParts.push("BPM/key auto-estimated; verify by ear before blending.");
          }

          const track = sanitiseTrack({
            id: trackId,
            title: parsed.title,
            artist: parsed.artist,
            bpm: parsed.bpm ?? cached?.bpm ?? 124,
            key: parsed.key ?? cached?.key ?? "8A",
            energy: 5,
            durationSec: duration,
            cueInSec: 0,
            cueOutSec: null,
            locked: false,
            notes: noteParts.join(" "),
            source: "local-file",
            fileFingerprint: fingerprint,
          });
          newTracks.push(track);
          existingIds.add(track.id);
          existingByFingerprint.set(fingerprint, track);
        }

        setImportProgress({
          current: files.length,
          total: files.length,
          fileName: "",
          stage: "saving",
          progress: 1,
        });

        const now = new Date().toISOString();
        mutateState((previous) => {
          const crates = previous.crates.map((crate) =>
            crate.id === targetCrate.id
              ? {
                  ...crate,
                  sourceLabel: label,
                  tracks: [...crate.tracks, ...newTracks],
                  updatedAt: now,
                }
              : crate,
          );
          return {
            ...previous,
            crates,
            activeCrateId: targetCrate.id,
            analysisCache: { ...previous.analysisCache, ...analysisCache },
            updatedAt: now,
          };
        });

        setPreviewSources((previous) => {
          const next = { ...previous };
          for (const source of Object.values(previews)) {
            const old = next[source.trackId];
            if (old && old.url !== source.url) URL.revokeObjectURL(old.url);
            next[source.trackId] = source;
          }
          return next;
        });

        const added = newTracks.length;
        const detail =
          `${added} track${added === 1 ? "" : "s"} added from ${label}` +
          (reused > 0 ? ` · ${reused} already cached` : "") +
          (fallbacks > 0 ? ` · ${fallbacks} analysed from filename only` : "");
        setNotice(detail, fallbacks > 0 ? "info" : "success");
      } catch {
        setNotice("The import could not finish. Try selecting the folder again.", "error");
      } finally {
        if (mountedRef.current) setImportProgress(null);
      }
    },
    [mutateState, setNotice],
  );

  const addTrackToSetlist = useCallback(
    (trackId: string) => {
      const currentState = stateRef.current;
      const currentSetlist = findSetlist(currentState, currentState.activeSetlistId);
      if (currentSetlist.trackIds.includes(trackId)) {
        setNotice("That track is already in the setlist.", "info");
        return;
      }
      mutateState((previous) => {
        const setlist = findSetlist(previous, previous.activeSetlistId);
        if (setlist.trackIds.includes(trackId)) return previous;
        const trackIds = [...setlist.trackIds, trackId];
        let customTargets = setlist.customTargets;
        if (setlist.curve === "custom") {
          customTargets = padCustomTargets(customTargets, trackIds.length);
          customTargets[trackIds.length - 1] = energyTargetForSlot(
            "warmup-peak-cooldown",
            trackIds.length - 1,
            trackIds.length,
          );
        }
        return updateSetlistById(previous, setlist.id, (current) => ({
          ...current,
          trackIds,
          customTargets,
        }));
      });
    },
    [mutateState, setNotice],
  );

  const replaceSetlistTrack = useCallback(
    (index: number, trackId: string) => {
      mutateState((previous) => {
        const setlist = findSetlist(previous, previous.activeSetlistId);
        if (index < 0 || index >= setlist.trackIds.length) return previous;
        const trackIds = setlist.trackIds.map((id, position) =>
          position === index ? trackId : id,
        );
        return updateSetlistById(previous, setlist.id, (current) => ({
          ...current,
          trackIds,
        }));
      });
    },
    [mutateState],
  );

  const removeSetlistTrack = useCallback(
    (index: number) => {
      mutateState((previous) => {
        const setlist = findSetlist(previous, previous.activeSetlistId);
        if (index < 0 || index >= setlist.trackIds.length) return previous;
        return updateSetlistById(previous, setlist.id, (current) => ({
          ...current,
          trackIds: current.trackIds.filter((_, position) => position !== index),
          customTargets: current.customTargets.filter((_, position) => position !== index),
        }));
      });
    },
    [mutateState],
  );

  const moveSetlistTrack = useCallback(
    (index: number, direction: -1 | 1) => {
      mutateState((previous) => {
        const setlist = findSetlist(previous, previous.activeSetlistId);
        const nextIndex = index + direction;
        if (index < 0 || index >= setlist.trackIds.length) return previous;
        if (nextIndex < 0 || nextIndex >= setlist.trackIds.length) return previous;
        const trackIds = [...setlist.trackIds];
        const current = trackIds[index];
        const other = trackIds[nextIndex];
        if (!current || !other) return previous;
        trackIds[index] = other;
        trackIds[nextIndex] = current;
        // Custom targets describe positions, so they intentionally do not move.
        return updateSetlistById(previous, setlist.id, (setlistCurrent) => ({
          ...setlistCurrent,
          trackIds,
        }));
      });
    },
    [mutateState],
  );

  const clearSetlist = useCallback(() => {
    mutateState((previous) => {
      const setlist = findSetlist(previous, previous.activeSetlistId);
      return updateSetlistById(previous, setlist.id, (current) => ({
        ...current,
        trackIds: [],
        customTargets: [],
      }));
    });
    setNotice("Setlist cleared. Locked flags stay on the crate tracks.", "info");
  }, [mutateState, setNotice]);

  const updateTrack = useCallback(
    (trackId: string, patch: Partial<Omit<Track, "id">>) => {
      mutateState((previous) => {
        const now = new Date().toISOString();
        return {
          ...previous,
          crates: previous.crates.map((crate) => ({
            ...crate,
            tracks: crate.tracks.map((track) =>
              track.id === trackId
                ? sanitiseTrack({ ...track, ...patch, id: track.id })
                : track,
            ),
            updatedAt: crate.tracks.some((track) => track.id === trackId)
              ? now
              : crate.updatedAt,
          })),
          updatedAt: now,
        };
      });
    },
    [mutateState],
  );

  const toggleTrackLock = useCallback(
    (trackId: string) => {
      const current = stateRef.current;
      const track = allTracksById(current).get(trackId);
      if (!track) return;
      updateTrack(trackId, { locked: !track.locked });
    },
    [updateTrack],
  );

  const removeTrack = useCallback(
    (trackId: string) => {
      const source = previewRef.current[trackId];
      if (source) URL.revokeObjectURL(source.url);
      setPreviewSources((previous) => {
        const next = { ...previous };
        delete next[trackId];
        return next;
      });
      mutateState((previous) => {
        const now = new Date().toISOString();
        return {
          ...previous,
          crates: previous.crates.map((crate) => ({
            ...crate,
            tracks: crate.tracks.filter((track) => track.id !== trackId),
            updatedAt: now,
          })),
          setlists: previous.setlists.map((setlist) => {
            const removedIndexes = setlist.trackIds
              .map((id, index) => ({ id, index }))
              .filter((entry) => entry.id === trackId)
              .map((entry) => entry.index);
            if (removedIndexes.length === 0) return setlist;
            return {
              ...setlist,
              trackIds: setlist.trackIds.filter((id) => id !== trackId),
              customTargets: setlist.customTargets.filter(
                (_, index) => !removedIndexes.includes(index),
              ),
              updatedAt: now,
            };
          }),
          updatedAt: now,
        };
      });
      setNotice("Track removed from the crate and every setlist.", "info");
    },
    [mutateState, setNotice],
  );

  const setEnergyCurve = useCallback(
    (curve: EnergyCurveId) => {
      mutateState((previous) => {
        const setlist = findSetlist(previous, previous.activeSetlistId);
        return updateSetlistById(previous, setlist.id, (current) => ({
          ...current,
          curve,
          customTargets:
            curve === "custom"
              ? padCustomTargets(
                  current.customTargets,
                  current.trackIds.length,
                )
              : current.customTargets,
        }));
      });
    },
    [mutateState],
  );

  const setCustomTarget = useCallback(
    (index: number, value: number) => {
      mutateState((previous) => {
        const setlist = findSetlist(previous, previous.activeSetlistId);
        if (index < 0 || index >= setlist.trackIds.length) return previous;
        const targets = padCustomTargets(setlist.customTargets, setlist.trackIds.length);
        targets[index] = Math.round(clamp(value, 1, 10) * 10) / 10;
        return updateSetlistById(previous, setlist.id, (current) => ({
          ...current,
          customTargets: targets,
        }));
      });
    },
    [mutateState],
  );

  const updateSettings = useCallback(
    (patch: Partial<ScoringSettings>) => {
      mutateState((previous) => {
        const settings = previous.settings;
        return {
          ...previous,
          settings: {
            harmonicWeight: clamp(
              patch.harmonicWeight ?? settings.harmonicWeight,
              0,
              100,
            ),
            bpmWeight: clamp(patch.bpmWeight ?? settings.bpmWeight, 0, 100),
            energyWeight: clamp(patch.energyWeight ?? settings.energyWeight, 0, 100),
            bpmTolerance: clamp(
              patch.bpmTolerance ?? settings.bpmTolerance,
              0.25,
              20,
            ),
            allowHalfDoubleTime:
              patch.allowHalfDoubleTime ?? settings.allowHalfDoubleTime,
          },
          updatedAt: new Date().toISOString(),
        };
      });
    },
    [mutateState],
  );

  const applyPreset = useCallback(
    (presetId: string) => {
      const preset = SCORING_PRESETS.find((candidate) => candidate.id === presetId);
      if (!preset) return;
      updateSettings(preset.settings);
      setNotice(`${preset.name} weights applied.`, "info");
    },
    [setNotice, updateSettings],
  );

  const autoArrange = useCallback((): AutoArrangeResult | null => {
    const current = stateRef.current;
    const setlist = findSetlist(current, current.activeSetlistId);
    const tracks = allTracksById(current);
    const result = runAutoArrange(setlist, tracks, current.settings);
    mutateState((previous) => {
      const active = findSetlist(previous, previous.activeSetlistId);
      return updateSetlistById(previous, active.id, (setlistCurrent) => ({
        ...setlistCurrent,
        trackIds: result.trackIds,
      }));
    });
    setNotice(
      result.movedCount === 0
        ? "Setlist already optimised for the current weights and arc."
        : `Auto-arranged ${result.movedCount} slots · fit score ${result.score.toFixed(1)}/100 · ${result.lockedCount} locked.`,
      "success",
    );
    return result;
  }, [mutateState, setNotice]);

  const refreshSuggestions = useCallback(
    (limit = 6): ScoredCandidate[] => {
      const current = stateRef.current;
      const setlist = findSetlist(current, current.activeSetlistId);
      const crate = findCrate(current, current.activeCrateId);
      return runSuggestNext(
        setlist,
        allTracksById(current),
        crate.tracks,
        current.settings,
        limit,
      );
    },
    [],
  );

  const setActiveCrate = useCallback(
    (crateId: string) => {
      mutateState((previous) =>
        previous.crates.some((crate) => crate.id === crateId)
          ? { ...previous, activeCrateId: crateId, updatedAt: new Date().toISOString() }
          : previous,
      );
    },
    [mutateState],
  );

  const createCrate = useCallback(
    (name: string) => {
      const now = new Date().toISOString();
      const crate: Crate = {
        id: createId("crate"),
        name: name.trim() || "Untitled Crate",
        sourceLabel: "Empty crate · select a folder to import",
        tracks: [],
        createdAt: now,
        updatedAt: now,
      };
      mutateState((previous) => ({
        ...previous,
        crates: [...previous.crates, crate],
        activeCrateId: crate.id,
        updatedAt: now,
      }));
      setNotice(`Crate “${crate.name}” created.`, "success");
    },
    [mutateState, setNotice],
  );

  const setActiveSetlist = useCallback(
    (setlistId: string) => {
      mutateState((previous) =>
        previous.setlists.some((setlist) => setlist.id === setlistId)
          ? {
              ...previous,
              activeSetlistId: setlistId,
              updatedAt: new Date().toISOString(),
            }
          : previous,
      );
    },
    [mutateState],
  );

  const createSetlist = useCallback(
    (name: string) => {
      const now = new Date().toISOString();
      const setlist: Setlist = {
        id: createId("setlist"),
        name: name.trim() || "Untitled Setlist",
        trackIds: [],
        curve: "warmup-peak-cooldown",
        customTargets: [],
        createdAt: now,
        updatedAt: now,
      };
      mutateState((previous) => ({
        ...previous,
        setlists: [...previous.setlists, setlist],
        activeSetlistId: setlist.id,
        updatedAt: now,
      }));
      setNotice(`Setlist “${setlist.name}” created.`, "success");
    },
    [mutateState, setNotice],
  );

  const duplicateSetlist = useCallback(() => {
    const current = stateRef.current;
    const source = findSetlist(current, current.activeSetlistId);
    const now = new Date().toISOString();
    const copy: Setlist = {
      id: createId("setlist"),
      name: `${source.name} copy`,
      trackIds: [...source.trackIds],
      curve: source.curve,
      customTargets: [...source.customTargets],
      createdAt: now,
      updatedAt: now,
    };
    mutateState((previous) => ({
      ...previous,
      setlists: [...previous.setlists, copy],
      activeSetlistId: copy.id,
      updatedAt: now,
    }));
    setNotice(`Duplicated “${source.name}” with ${copy.trackIds.length} tracks.`, "success");
  }, [mutateState, setNotice]);

  const renameSetlist = useCallback(
    (name: string) => {
      mutateState((previous) => {
        const setlist = findSetlist(previous, previous.activeSetlistId);
        return updateSetlistById(previous, setlist.id, (current) => ({
          ...current,
          name: name.trim().slice(0, 120) || current.name,
        }));
      });
    },
    [mutateState],
  );

  const resetAll = useCallback(() => {
    clearPlannerState(getStorage());
    setState(createDefaultState());
    setStorageStatus("saved");
    setNotice("Workspace cleared. Your crate and setlist are empty.", "success");
  }, [setNotice]);

  return {
    state,
    hydrated,
    storageStatus,
    activeCrate,
    activeSetlist,
    allTracks,
    analysis,
    suggestions,
    previewSources,
    importProgress,
    notice,
    setNotice,
    dismissNotice,
    importLocalFiles,
    addTrackToSetlist,
    replaceSetlistTrack,
    removeSetlistTrack,
    moveSetlistTrack,
    clearSetlist,
    updateTrack,
    toggleTrackLock,
    removeTrack,
    setEnergyCurve,
    setCustomTarget,
    updateSettings,
    applyPreset,
    autoArrange,
    refreshSuggestions,
    setActiveCrate,
    createCrate,
    setActiveSetlist,
    createSetlist,
    duplicateSetlist,
    renameSetlist,
    resetAll,
  };
}

export const DEFAULT_SETTINGS = DEFAULT_SCORING_SETTINGS;
