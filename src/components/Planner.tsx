"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePlannerState } from "@/hooks/usePlannerState";
import type { Track } from "@/lib/types";
import { Header } from "@/components/Header";
import { CratePanel } from "@/components/CratePanel";
import { SetlistPanel } from "@/components/SetlistPanel";
import { ScoringPanel } from "@/components/ScoringPanel";
import { ExportPanel } from "@/components/ExportPanel";
import { PhraseBar } from "@/components/PhraseBar";
import { PreviewPlayer } from "@/components/PreviewPlayer";
import { TrackEditor } from "@/components/TrackEditor";
import { Toast } from "@/components/Toast";
import { cn } from "@/components/ui";

type InspectorTab = "scoring" | "phrase" | "export";

const QUICK_START = [
  {
    title: "Load a crate",
    body: "Drop a folder or choose files. BPM, Camelot key, and duration are read locally.",
  },
  {
    title: "Shape the arc",
    body: "Choose an energy curve, then lock the tracks that define the night.",
  },
  {
    title: "Let it arrange",
    body: "Auto-Arrange optimises the unlocked order around harmony, tempo, and energy.",
  },
  {
    title: "Take it out",
    body: "Export Markdown notes, a booth cue sheet, or a CSV for the rest of the team.",
  },
];

const TABS: Array<{ id: InspectorTab; label: string }> = [
  { id: "scoring", label: "Scoring & weights" },
  { id: "phrase", label: "Phrase calculator" },
  { id: "export", label: "Export" },
];

export function Planner() {
  const planner = usePlannerState();
  const [previewTrackId, setPreviewTrackId] = useState<string | null>(null);
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [tab, setTab] = useState<InspectorTab>("scoring");
  const [showGuide, setShowGuide] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const didMountScroll = useRef(false);

  const previewTrack = useMemo(
    () => (previewTrackId ? planner.allTracks.get(previewTrackId) ?? null : null),
    [previewTrackId, planner.allTracks],
  );
  const previewSource = previewTrackId ? planner.previewSources[previewTrackId] : undefined;
  const editingTrack = useMemo(
    () => (editingTrackId ? planner.allTracks.get(editingTrackId) ?? null : null),
    [editingTrackId, planner.allTracks],
  );

  const handlePreview = (track: Track): void => {
    if (!planner.previewSources[track.id]) {
      planner.setNotice("Preview requires a local audio file.", "info");
      return;
    }
    setPreviewTrackId(track.id);
  };

  const defaultCalcBpm =
    previewTrack?.bpm ??
    (planner.analysis.stats.averageBpm > 0 ? Math.round(planner.analysis.stats.averageBpm) : 126);

  const trackIds = planner.activeSetlist.trackIds;
  const toggleTrackLock = planner.toggleTrackLock;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === "Escape") {
        if (editingTrackId) setEditingTrackId(null);
        else if (previewTrackId) setPreviewTrackId(null);
        return;
      }

      const total = trackIds.length;
      if (total === 0) return;
      const lower = event.key.toLowerCase();

      if (lower === "j" || event.key === "ArrowDown") {
        event.preventDefault();
        setSelectedIndex((index) => Math.min(total - 1, index + 1));
      } else if (lower === "k" || event.key === "ArrowUp") {
        event.preventDefault();
        setSelectedIndex((index) => Math.max(0, index - 1));
      } else if (lower === "l") {
        const trackId = trackIds[selectedIndex];
        if (trackId) toggleTrackLock(trackId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [trackIds, selectedIndex, toggleTrackLock, editingTrackId, previewTrackId]);

  useEffect(() => {
    setSelectedIndex((index) => Math.min(index, Math.max(0, trackIds.length - 1)));
  }, [trackIds.length]);

  useEffect(() => {
    if (!didMountScroll.current) {
      didMountScroll.current = true;
      return;
    }
    const element = document.querySelector(`[data-slot-index="${selectedIndex}"]`);
    element?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  return (
    <div className="min-h-screen pb-28">
      <Header
        storageStatus={planner.storageStatus}
        stats={planner.analysis.stats}
        setlistName={planner.activeSetlist.name}
        isPlaying={Boolean(previewTrack && previewSource)}
      />

      <main className="mx-auto max-w-[1680px] px-4 sm:px-8">
        <section aria-label="How it works" className="border-b border-line/70">
          <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 py-4">
            <p className="max-w-[66ch] font-display text-[18px] leading-snug text-ink-soft">
              {planner.activeCrate.tracks.length === 0
                ? "A blank desk, ready when you are."
                : "The crate is loaded. Shape the arc."}{" "}
              <span className="text-ink">
                BPM, key, and duration stay on this machine.
              </span>
            </p>
            <button
              type="button"
              onClick={() => setShowGuide((previous) => !previous)}
              className="shrink-0 text-[11.5px] text-ink-faint underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
              aria-expanded={showGuide}
            >
              {showGuide ? "Hide the walkthrough" : "How it works"}
            </button>
          </div>

          {showGuide ? (
            <ol className="grid gap-x-12 pb-6 md:grid-cols-2">
              {QUICK_START.map((item, index) => (
                <li
                  key={item.title}
                  className="flex gap-4 border-t border-line/60 py-3"
                >
                  <span className="pt-0.5 font-mono text-[11px] tabular-nums text-accent">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-[16px] leading-tight text-ink">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-ink-soft">
                      {item.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          ) : null}
        </section>

        <div className="grid grid-cols-1 gap-x-8 gap-y-8 pt-6 xl:grid-cols-[300px_minmax(0,1fr)]">
          <div className="min-w-0 xl:sticky xl:top-4 xl:h-[calc(100vh-2rem)] xl:border-r xl:border-line/60 xl:pr-6">
            <CratePanel
              planner={planner}
              previewTrackId={previewTrackId}
              onPreviewTrack={handlePreview}
              onEditTrack={setEditingTrackId}
            />
          </div>

          <div className="min-w-0 space-y-9">
            <SetlistPanel
              planner={planner}
              onEditTrack={setEditingTrackId}
              onPreviewTrack={handlePreview}
              previewTrackId={previewTrackId}
              selectedIndex={selectedIndex}
              onSelectIndex={setSelectedIndex}
            />

            <div>
              <div
                className="flex flex-wrap items-center gap-x-5 border-b border-line"
                role="tablist"
                aria-label="Deck tools"
              >
                {TABS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === item.id}
                    onClick={() => setTab(item.id)}
                    className={cn(
                      "-mb-px border-b-2 px-0.5 py-2.5 text-[12px] transition-colors",
                      tab === item.id
                        ? "border-accent text-ink"
                        : "border-transparent text-ink-faint hover:text-ink",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="pt-4">
                {tab === "scoring" ? (
                  <ScoringPanel planner={planner} />
                ) : tab === "phrase" ? (
                  <PhraseBar defaultBpm={defaultCalcBpm} />
                ) : (
                  <ExportPanel planner={planner} />
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      {previewTrack && previewSource ? (
        <PreviewPlayer
          key={`${previewTrack.id}-${previewSource.url}`}
          track={previewTrack}
          source={previewSource}
          onClose={() => setPreviewTrackId(null)}
        />
      ) : null}

      {editingTrack ? (
        <TrackEditor
          key={editingTrack.id}
          track={editingTrack}
          onSave={(patch) => planner.updateTrack(editingTrack.id, patch)}
          onClose={() => setEditingTrackId(null)}
        />
      ) : null}

      <Toast notice={planner.notice} onDismiss={planner.dismissNotice} />
    </div>
  );
}
