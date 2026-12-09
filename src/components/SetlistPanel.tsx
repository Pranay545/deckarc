"use client";

import { useState } from "react";
import { ENERGY_CURVES } from "@/lib/types";
import type {
  EnergyCurveId,
  ScoringSettings,
  SetlistAnalysis,
  Track,
} from "@/lib/types";
import { formatBpm } from "@/lib/bpm";
import { evaluateTransition } from "@/lib/scoring";
import { formatDurationLong } from "@/lib/tracks";
import type { UsePlannerState } from "@/hooks/usePlannerState";
import { ArcChart } from "@/components/ArcChart";
import { SetlistSlot } from "@/components/SetlistSlot";
import { Button, Panel, PanelHeader, Select, TextInput } from "@/components/ui";
import {
  IconArrowRight,
  IconCheck,
  IconCopy,
  IconEdit,
  IconPlus,
  IconRefresh,
  IconTrash,
  IconWarning,
} from "@/components/icons";

const CURVE_LABELS: Record<EnergyCurveId, string> = {
  "warmup-peak-cooldown": "Warm-up → Peak → Cool-down",
  "steady-build": "Steady Build",
  roller: "High-Energy Roller",
  custom: "Custom per-slot targets",
};

function camelotValue(key: string): number {
  return Number(key.slice(0, -1)) * 2 + (key.endsWith("B") ? 1 : 0);
}

function findBestFit(
  analysis: SetlistAnalysis,
  crateTracks: Track[],
  settings: ScoringSettings,
  setlistIds: Set<string>,
): { track: Track; score: number } | null {
  const index = analysis.stats.weakestTransitionIndex;
  const current = analysis.stats.weakestTransitionScore;
  if (index === null || current === null) return null;
  const slot = analysis.slots[index];
  if (!slot) return null;
  const previous = analysis.slots[index - 1];
  const next = analysis.slots[index + 1];

  let best: { track: Track; score: number } | null = null;

  for (const candidate of crateTracks) {
    if (setlistIds.has(candidate.id) || candidate.id === slot.track.id) continue;
    const scores: number[] = [];

    if (previous) {
      scores.push(
        evaluateTransition(previous.track, candidate, {
          settings,
          targetEnergy: slot.targetEnergy,
          previousTargetEnergy: previous.targetEnergy,
          arcLabel: slot.arcLabel,
        }).total,
      );
    }
    if (next) {
      scores.push(
        evaluateTransition(candidate, next.track, {
          settings,
          targetEnergy: next.targetEnergy,
          previousTargetEnergy: slot.targetEnergy,
          arcLabel: next.arcLabel,
        }).total,
      );
    }
    if (scores.length === 0) continue;
    const score = scores.reduce((sum, value) => sum + value, 0) / scores.length;
    if (!best || score > best.score) best = { track: candidate, score };
  }

  if (!best || best.score < current + 0.5) return null;
  return best;
}

export function SetlistPanel({
  planner,
  onEditTrack,
  onPreviewTrack,
  previewTrackId,
  selectedIndex,
  onSelectIndex,
}: {
  planner: UsePlannerState;
  onEditTrack: (trackId: string) => void;
  onPreviewTrack: (track: Track) => void;
  previewTrackId: string | null;
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
}) {
  const [creatingSetlist, setCreatingSetlist] = useState(false);
  const [newSetlistName, setNewSetlistName] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState("");

  const { analysis, activeSetlist, activeCrate } = planner;
  const { stats, slots } = analysis;
  const topSuggestion = planner.suggestions[0] ?? null;

  const setlistSet = new Set(activeSetlist.trackIds);
  const unaddedCrateTracks = activeCrate.tracks.filter((t) => !setlistSet.has(t.id));

  const bpms = slots.map((slot) => slot.track.bpm);
  const bpmMin = bpms.length > 0 ? Math.min(...bpms) : null;
  const bpmMax = bpms.length > 0 ? Math.max(...bpms) : null;
  const uniqueKeys = Array.from(new Set(slots.map((slot) => slot.track.key))).sort(
    (a, b) => camelotValue(a) - camelotValue(b),
  );

  const weakestIndex = stats.weakestTransitionIndex;
  const weakestSlot = weakestIndex !== null ? slots[weakestIndex] : undefined;
  const bestFit =
    slots.length > 1
      ? findBestFit(analysis, activeCrate.tracks, planner.state.settings, setlistSet)
      : null;

  const handleAddAllAndArrange = (): void => {
    unaddedCrateTracks.forEach((track) => {
      planner.addTrackToSetlist(track.id);
    });
    window.setTimeout(() => {
      planner.autoArrange();
    }, 0);
  };

  const handleReplaceWeakest = (): void => {
    if (!bestFit || weakestIndex === null) return;
    planner.replaceSetlistTrack(weakestIndex, bestFit.track.id);
    planner.setNotice(
      `Swapped slot ${weakestIndex + 1} for “${bestFit.track.title}”.`,
      "success",
    );
  };

  return (
    <div className="space-y-8">
      <Panel>
        <PanelHeader
          title="Setlist"
          actions={
            <div className="flex flex-wrap items-center gap-1.5">
              {unaddedCrateTracks.length > 0 ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleAddAllAndArrange}
                  title="Add all crate tracks and sequence by BPM, key, and energy"
                >
                  <IconPlus size={12} />
                  Add {unaddedCrateTracks.length} &amp; sort
                </Button>
              ) : null}
              <Button
                variant="primary"
                size="sm"
                onClick={() => planner.autoArrange()}
                disabled={slots.length < 2}
                title="Optimize track order while keeping locked slots fixed"
              >
                <IconRefresh size={12} />
                Auto-arrange
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => planner.duplicateSetlist()}
                aria-label="Duplicate setlist"
                title="Duplicate setlist"
              >
                <IconCopy size={12} />
              </Button>
              {slots.length > 0 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => planner.clearSetlist()}
                  title="Clear setlist slots"
                >
                  <IconTrash size={11} />
                  Clear
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setCreatingSetlist((v) => !v)}
                aria-label="New setlist"
                title="New setlist"
              >
                <IconPlus size={13} />
              </Button>
            </div>
          }
        />

        <div className="pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-[180px] flex-1">
              {renaming ? (
                <form
                  className="flex items-center gap-1.5"
                  onSubmit={(event) => {
                    event.preventDefault();
                    planner.renameSetlist(renameValue);
                    setRenaming(false);
                  }}
                >
                  <TextInput
                    value={renameValue}
                    onChange={(event) => setRenameValue(event.target.value)}
                    maxLength={80}
                    autoFocus
                  />
                  <Button variant="primary" size="sm" type="submit">
                    Save
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setRenaming(false)}
                  >
                    Cancel
                  </Button>
                </form>
              ) : (
                <div className="flex items-center gap-1.5">
                  <Select
                    value={activeSetlist.id}
                    onChange={(event) => planner.setActiveSetlist(event.target.value)}
                    aria-label="Active setlist"
                  >
                    {planner.state.setlists.map((setlist) => (
                      <option key={setlist.id} value={setlist.id}>
                        {setlist.name} ({setlist.trackIds.length})
                      </option>
                    ))}
                  </Select>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setRenameValue(activeSetlist.name);
                      setRenaming(true);
                    }}
                    aria-label="Rename setlist"
                    title="Rename setlist"
                  >
                    <IconEdit size={12} />
                  </Button>
                </div>
              )}
            </div>

            <div className="w-full sm:w-[250px]">
              <Select
                value={activeSetlist.curve}
                onChange={(event) =>
                  planner.setEnergyCurve(event.target.value as EnergyCurveId)
                }
                aria-label="Energy arc curve"
              >
                {ENERGY_CURVES.map((curveId) => (
                  <option key={curveId} value={curveId}>
                    Arc: {CURVE_LABELS[curveId]}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {creatingSetlist ? (
            <form
              className="mt-2 flex items-center gap-1.5"
              onSubmit={(event) => {
                event.preventDefault();
                planner.createSetlist(newSetlistName);
                setNewSetlistName("");
                setCreatingSetlist(false);
              }}
            >
              <TextInput
                value={newSetlistName}
                onChange={(event) => setNewSetlistName(event.target.value)}
                placeholder="New setlist name"
                maxLength={80}
                autoFocus
              />
              <Button variant="primary" size="sm" type="submit">
                Create
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCreatingSetlist(false)}
              >
                Cancel
              </Button>
            </form>
          ) : null}

          {slots.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-1.5 border-t border-line/60 pt-3">
              <span className="font-display text-[24px] leading-none text-ink">
                {stats.overallScore.toFixed(0)}
                <span className="ml-1 font-sans text-[11px] text-ink-faint">/100 overall</span>
              </span>
              <span className="hidden h-3 w-px bg-line sm:block" aria-hidden="true" />
              <span className="font-mono text-[10.5px] text-ink-soft">
                Blend <strong className="font-medium text-ink">{stats.transitionScore.toFixed(0)}</strong>
              </span>
              <span className="font-mono text-[10.5px] text-ink-soft">
                Arc fit <strong className="font-medium text-ink">{stats.arcFitScore.toFixed(0)}</strong>
              </span>
              <span className="font-mono text-[10.5px] text-ink-soft">
                Energy{" "}
                <strong className="font-medium text-ink">{stats.averageEnergy.toFixed(1)}</strong>
              </span>
              {bpmMin !== null && bpmMax !== null ? (
                <span
                  className="font-mono text-[10.5px] text-ink-soft"
                  title={`BPM span ${formatBpm(bpmMax - bpmMin)}`}
                >
                  BPM{" "}
                  <strong className="font-medium text-ink">
                    {formatBpm(bpmMin)}–{formatBpm(bpmMax)}
                  </strong>
                </span>
              ) : null}
              <span className="font-mono text-[10.5px] text-ink-soft" title={uniqueKeys.join(", ")}>
                Keys{" "}
                <strong className="font-medium text-ink">
                  {uniqueKeys.length}
                  {uniqueKeys.length <= 3 && uniqueKeys.length > 0
                    ? ` · ${uniqueKeys.join(" ")}`
                    : uniqueKeys.length > 3
                      ? ` · ${uniqueKeys[0]}…${uniqueKeys[uniqueKeys.length - 1]}`
                      : ""}
                </strong>
              </span>
              <span className="font-mono text-[10.5px] text-ink-soft">
                Runtime{" "}
                <strong className="font-medium text-ink">
                  {formatDurationLong(stats.totalRuntimeSec)}
                </strong>
              </span>
              <span className="ml-auto hidden text-[10px] text-ink-faint md:inline">
                Space preview · J/K select · L lock
              </span>
            </div>
          ) : null}
        </div>

        {weakestSlot &&
        weakestIndex !== null &&
        stats.weakestTransitionScore !== null &&
        stats.weakestTransitionScore < 70 ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-l-2 border-rust bg-rust/[0.06] py-2 pl-3 pr-3">
            <div className="flex min-w-0 items-center gap-2">
              <IconWarning size={13} className="shrink-0 text-rust" />
              <p className="min-w-0 truncate font-mono text-[10.5px] text-rust">
                <span className="text-rust/80">Weakest link</span>{" "}
                <strong>#{weakestIndex + 1}</strong> ·{" "}
                {stats.weakestTransitionScore.toFixed(0)}/100 ·{" "}
                <span className="text-ink">
                  {slots[weakestIndex - 1]?.track.title ?? "Previous"} → {weakestSlot.track.title}
                </span>
              </p>
            </div>
            {bestFit ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleReplaceWeakest}
                title={`Swap slot ${weakestIndex + 1} for ${bestFit.track.title} (${bestFit.score.toFixed(0)} blend)`}
              >
                <IconCheck size={11} />
                Best fit: {bestFit.track.title} · {bestFit.score.toFixed(0)}
              </Button>
            ) : (
              <span className="font-mono text-[9.5px] text-ink-faint">
                No better crate match
              </span>
            )}
          </div>
        ) : null}

        {topSuggestion && slots.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-l-2 border-accent/70 bg-gold/[0.05] py-2 pl-3 pr-3">
            <div className="min-w-0 flex-1">
              <p className="text-[10.5px] text-ink-faint">
                Next track candidate · rank {topSuggestion.rankScore.toFixed(0)}
              </p>
              <p className="truncate text-[12px] font-medium text-ink">
                {topSuggestion.track.title}{" "}
                <span className="font-normal text-ink-soft">
                  — {topSuggestion.track.artist}
                  {topSuggestion.transition ? ` (${topSuggestion.transition.summary})` : ""}
                </span>
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => planner.addTrackToSetlist(topSuggestion.track.id)}
            >
              Append
              <IconArrowRight size={11} />
            </Button>
          </div>
        ) : null}

        {slots.length === 0 ? (
          <div className="py-10 sm:py-14">
            <div className="max-w-xl">
              <h2 className="font-display text-[32px] leading-[1.03] tracking-[-0.01em] text-ink">
                {activeCrate.tracks.length > 0
                  ? "The setlist is still blank"
                  : "An empty desk, and a long night ahead"}
              </h2>
              <p className="mt-2.5 text-[13px] leading-relaxed text-ink-soft">
                {activeCrate.tracks.length > 0
                  ? "Add tracks from the crate, or let Auto-arrange sequence them by Camelot key, tempo, and energy."
                  : "Import .mp3, .wav, .flac, .m4a, or .ogg files in the crate. BPM, Camelot key, and duration are read locally — nothing leaves this machine."}
              </p>
              {activeCrate.tracks.length > 0 ? (
                <Button
                  variant="primary"
                  size="sm"
                  className="mt-5"
                  onClick={handleAddAllAndArrange}
                >
                  <IconRefresh size={12} />
                  Add all &amp; auto-arrange
                </Button>
              ) : (
                <p className="mt-5 font-mono text-[10px] text-ink-faint">
                  Crate → Import → Arrange → Export
                </p>
              )}
            </div>
            <div className="mt-9 h-px w-full prism-rule opacity-50" aria-hidden="true" />
          </div>
        ) : (
          <ul className="divide-y divide-line/70">
            {slots.map((slot, index) => (
              <SetlistSlot
                key={`${slot.track.id}-${index}`}
                slot={slot}
                isFirst={index === 0}
                isLast={index === slots.length - 1}
                isCustomCurve={activeSetlist.curve === "custom"}
                hasPreview={Boolean(planner.previewSources[slot.track.id])}
                isPreviewing={previewTrackId === slot.track.id}
                isSelected={selectedIndex === index}
                isWeakest={weakestIndex === index}
                onSelect={() => onSelectIndex(index)}
                onMove={(direction) => planner.moveSetlistTrack(index, direction)}
                onRemove={() => planner.removeSetlistTrack(index)}
                onToggleLock={() => planner.toggleTrackLock(slot.track.id)}
                onEdit={() => onEditTrack(slot.track.id)}
                onPreview={() => onPreviewTrack(slot.track)}
                onSetCustomTarget={(value) => planner.setCustomTarget(index, value)}
                onUpdateTrack={(patch) => planner.updateTrack(slot.track.id, patch)}
              />
            ))}
          </ul>
        )}
      </Panel>

      {slots.length > 0 ? <ArcChart analysis={analysis} /> : null}
    </div>
  );
}
