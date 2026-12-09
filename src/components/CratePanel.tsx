"use client";

import { useMemo, useRef, useState } from "react";
import type { DragEvent } from "react";
import { AUDIO_ACCEPT, filterAudioFiles } from "@/lib/file-metadata";
import { collectDroppedFiles, folderLabelFromFiles } from "@/lib/file-drop";
import { ALL_CAMELOT_KEYS, CAMELOT_MUSICAL_KEYS } from "@/lib/camelot";
import { formatBpm } from "@/lib/bpm";
import { formatTimecode } from "@/lib/tracks";
import type { Track } from "@/lib/types";
import type { UsePlannerState } from "@/hooks/usePlannerState";
import {
  Button,
  KeyTag,
  Panel,
  PanelHeader,
  Select,
  TextInput,
  cn,
} from "@/components/ui";
import {
  IconCheck,
  IconEdit,
  IconFolder,
  IconLock,
  IconPlay,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconX,
} from "@/components/icons";

type SourceFilter = "all" | "local-file" | "manual";

function trackMatches(
  track: Track,
  query: string,
  source: SourceFilter,
  key: string,
  bpmMin: number | null,
  bpmMax: number | null,
): boolean {
  if (source !== "all" && track.source !== source) return false;
  if (key !== "all" && track.key !== key) return false;
  if (bpmMin !== null && track.bpm < bpmMin) return false;
  if (bpmMax !== null && track.bpm > bpmMax) return false;
  if (!query) return true;
  const haystack = `${track.title} ${track.artist} ${track.notes} ${track.key}`.toLowerCase();
  return haystack.includes(query);
}

const STAGE_LABELS: Record<string, string> = {
  metadata: "Reading metadata",
  decode: "Decoding audio",
  tempo: "Estimating BPM",
  key: "Detecting key",
  saving: "Saving",
  done: "Done",
};

export function CratePanel({
  planner,
  previewTrackId,
  onPreviewTrack,
  onEditTrack,
}: {
  planner: UsePlannerState;
  previewTrackId: string | null;
  onPreviewTrack: (track: Track) => void;
  onEditTrack: (trackId: string) => void;
}) {
  const folderInputRef = useRef<HTMLInputElement>(null);
  const filesInputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [keyFilter, setKeyFilter] = useState<string>("all");
  const [bpmMin, setBpmMin] = useState("");
  const [bpmMax, setBpmMax] = useState("");
  const [sort, setSort] = useState("crate");
  const [showFilters, setShowFilters] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [collecting, setCollecting] = useState(false);
  const [creatingCrate, setCreatingCrate] = useState(false);
  const [crateName, setCrateName] = useState("");

  const setlistIds = new Set(planner.activeSetlist.trackIds);
  const isEmptyCrate = planner.activeCrate.tracks.length === 0;

  const filtered = useMemo(() => {
    const min = Number.parseInt(bpmMin, 10);
    const max = Number.parseInt(bpmMax, 10);
    const list = planner.activeCrate.tracks.filter((track) =>
      trackMatches(
        track,
        query.trim().toLowerCase(),
        sourceFilter,
        keyFilter,
        Number.isFinite(min) ? min : null,
        Number.isFinite(max) ? max : null,
      ),
    );
    switch (sort) {
      case "bpm":
        return [...list].sort((a, b) => a.bpm - b.bpm || a.title.localeCompare(b.title));
      case "bpm-desc":
        return [...list].sort((a, b) => b.bpm - a.bpm || a.title.localeCompare(b.title));
      case "key":
        return [...list].sort(
          (a, b) =>
            Number(a.key.slice(0, -1)) - Number(b.key.slice(0, -1)) ||
            a.key.localeCompare(b.key),
        );
      case "energy":
        return [...list].sort((a, b) => b.energy - a.energy || a.bpm - b.bpm);
      case "title":
        return [...list].sort((a, b) => a.title.localeCompare(b.title));
      default:
        return list;
    }
  }, [planner.activeCrate.tracks, query, sourceFilter, keyFilter, bpmMin, bpmMax, sort]);

  const hasFilters =
    query.trim().length > 0 ||
    sourceFilter !== "all" ||
    keyFilter !== "all" ||
    bpmMin.trim().length > 0 ||
    bpmMax.trim().length > 0 ||
    sort !== "crate";

  const clearFilters = (): void => {
    setQuery("");
    setSourceFilter("all");
    setKeyFilter("all");
    setBpmMin("");
    setBpmMax("");
    setSort("crate");
  };

  const handleFolderFiles = (files: FileList | null): void => {
    if (!files || files.length === 0) return;
    const audio = filterAudioFiles(Array.from(files));
    const label = folderLabelFromFiles(audio);
    void planner.importLocalFiles(audio, label);
  };

  const handleFilePicker = (files: FileList | null): void => {
    if (!files || files.length === 0) return;
    const audio = filterAudioFiles(Array.from(files));
    void planner.importLocalFiles(
      audio,
      audio.length > 0 ? `Selected files (${audio.length})` : "Selected files (0)",
    );
  };

  const handleDrop = async (event: DragEvent<HTMLDivElement>): Promise<void> => {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (event.dataTransfer.files.length === 0 && event.dataTransfer.items.length === 0) return;
    setCollecting(true);
    try {
      const collection = await collectDroppedFiles(event.dataTransfer);
      await planner.importLocalFiles(collection.files, collection.label);
    } finally {
      setCollecting(false);
    }
  };

  const busy = planner.importProgress !== null || collecting;

  return (
    <Panel className="flex min-h-0 flex-col overflow-hidden xl:h-full">
      <PanelHeader
        title="Crate"
        actions={
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10.5px] tabular-nums text-ink-faint">
              {planner.activeCrate.tracks.length.toString().padStart(2, "0")}
            </span>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setCreatingCrate((value) => !value)}
              aria-label="New crate"
              title="New crate"
            >
              <IconPlus size={13} />
            </Button>
          </div>
        }
      />

      <div className="pt-3">
        <Select
          value={planner.activeCrate.id}
          onChange={(event) => planner.setActiveCrate(event.target.value)}
          aria-label="Active crate"
          className="h-8 w-full"
        >
          {planner.state.crates.map((crate) => (
            <option key={crate.id} value={crate.id}>
              {crate.name} ({crate.tracks.length})
            </option>
          ))}
        </Select>
        <p className="mt-1 truncate font-mono text-[9.5px] text-ink-faint">
          {planner.activeCrate.sourceLabel}
        </p>
        <div className="mt-2.5 flex items-center gap-1.5">
          <Button
            variant="primary"
            size="sm"
            onClick={() => filesInputRef.current?.click()}
            disabled={busy}
            title="Choose individual audio files"
            className="max-w-[260px] flex-1"
          >
            Choose files
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => folderInputRef.current?.click()}
            disabled={busy}
            title="Select a folder (for example Desktop/DJ-Crate)"
          >
            <IconFolder size={12} />
            Folder
          </Button>
          {!isEmptyCrate ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => folderInputRef.current?.click()}
              disabled={busy}
              aria-label="Re-scan folder"
              title="Re-scan folder"
            >
              <IconRefresh size={12} />
            </Button>
          ) : null}
        </div>

        {creatingCrate ? (
          <form
            className="mt-2 flex items-center gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              planner.createCrate(crateName);
              setCrateName("");
              setCreatingCrate(false);
            }}
          >
            <TextInput
              value={crateName}
              onChange={(event) => setCrateName(event.target.value)}
              placeholder="Crate name"
              maxLength={80}
              autoFocus
            />
            <Button variant="primary" size="sm" type="submit">
              Add
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setCreatingCrate(false)}
              aria-label="Cancel"
            >
              <IconX size={12} />
            </Button>
          </form>
        ) : null}

        {planner.importProgress ? (
          <div className="mt-3">
            <div className="flex items-center justify-between gap-2 font-mono text-[9.5px]">
              <span className="truncate text-ink">
                {STAGE_LABELS[planner.importProgress.stage] ?? planner.importProgress.stage}
              </span>
              <span className="shrink-0 tabular-nums text-ink-faint">
                {planner.importProgress.current}/{planner.importProgress.total}
              </span>
            </div>
            <div className="mt-1.5 h-[3px] bg-line">
              <div
                className="h-full bg-accent transition-[width]"
                style={{ width: `${Math.round(planner.importProgress.progress * 100)}%` }}
              />
            </div>
            <p className="mt-1 truncate font-mono text-[9px] text-ink-faint">
              {planner.importProgress.fileName}
            </p>
          </div>
        ) : null}

        <input
          ref={folderInputRef}
          type="file"
          multiple
          accept={AUDIO_ACCEPT}
          className="hidden"
          webkitdirectory=""
          directory=""
          onChange={(event) => {
            handleFolderFiles(event.target.files);
            event.target.value = "";
          }}
        />
        <input
          ref={filesInputRef}
          type="file"
          multiple
          accept={AUDIO_ACCEPT}
          className="hidden"
          onChange={(event) => {
            handleFilePicker(event.target.files);
            event.target.value = "";
          }}
        />
      </div>

      {!isEmptyCrate ? (
        <div className="mt-3 border-t border-line/60 pt-3">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <IconSearch
                size={12}
                className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-ink-faint"
              />
              <TextInput
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search tracks"
                className="h-7 pl-7"
                aria-label="Search crate"
              />
            </div>
            <Button
              variant={showFilters || hasFilters ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setShowFilters((value) => !value)}
              className="h-7"
            >
              Filters
              {hasFilters ? " ·" : ""}
            </Button>
          </div>

          {showFilters ? (
            <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-line/60 pt-2">
              <Select
                value={sourceFilter}
                onChange={(event) => setSourceFilter(event.target.value as SourceFilter)}
                aria-label="Source"
              >
                <option value="all">All sources</option>
                <option value="local-file">Local files</option>
                <option value="manual">Manual</option>
              </Select>
              <Select
                value={keyFilter}
                onChange={(event) => setKeyFilter(event.target.value)}
                aria-label="Camelot key"
              >
                <option value="all">Any key</option>
                {ALL_CAMELOT_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {key} · {CAMELOT_MUSICAL_KEYS[key]}
                  </option>
                ))}
              </Select>
              <TextInput
                value={bpmMin}
                onChange={(event) => setBpmMin(event.target.value)}
                placeholder="Min BPM"
                inputMode="numeric"
                aria-label="Min BPM"
              />
              <TextInput
                value={bpmMax}
                onChange={(event) => setBpmMax(event.target.value)}
                placeholder="Max BPM"
                inputMode="numeric"
                aria-label="Max BPM"
              />
              <Select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                aria-label="Sort"
                className="col-span-2"
              >
                <option value="crate">Sort: Crate order</option>
                <option value="bpm">Sort: BPM ascending</option>
                <option value="bpm-desc">Sort: BPM descending</option>
                <option value="key">Sort: Camelot key</option>
                <option value="energy">Sort: Energy descending</option>
                <option value="title">Sort: Title A-Z</option>
              </Select>
              {hasFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="col-span-2 text-right text-[10.5px] text-ink-soft underline decoration-line-strong underline-offset-2 hover:text-ink"
                >
                  Reset filters
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <div
        onDragEnter={(event) => {
          event.preventDefault();
          dragDepth.current += 1;
          setDragging(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          event.preventDefault();
          dragDepth.current -= 1;
          if (dragDepth.current <= 0) {
            dragDepth.current = 0;
            setDragging(false);
          }
        }}
        onDrop={(event) => void handleDrop(event)}
        className={cn(
          "mt-3 min-h-[260px] flex-1 overflow-y-auto transition-colors",
          dragging && "bg-accent/[0.04]",
        )}
      >
        {isEmptyCrate ? (
          <div className="relative min-h-[300px] overflow-hidden py-4">
            <div
              className="pointer-events-none absolute -right-14 top-0 h-44 w-44 rounded-full vinyl-grooves opacity-60"
              aria-hidden="true"
            />
            <div className="relative max-w-[32ch]">
              <p className="font-display text-[27px] leading-[1.04] tracking-[-0.01em] text-ink">
                {dragging ? "Drop to analyse" : "Nothing in the crate yet"}
              </p>
              <p className="mt-2.5 text-[12.5px] leading-relaxed text-ink-soft">
                Drop a folder or choose audio files above. BPM, Camelot key, and duration are
                read locally — nothing leaves this machine.
              </p>
              <p className="mt-4 font-mono text-[9.5px] text-ink-faint">
                mp3 · wav · flac · m4a · ogg
              </p>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
            <p className="font-display text-[17px] text-ink">No matching tracks</p>
            <Button variant="secondary" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          </div>
        ) : (
          <ul className="divide-y divide-line/70">
            {filtered.map((track) => {
              const added = setlistIds.has(track.id);
              const isPreview = previewTrackId === track.id;
              const hasPreview = Boolean(planner.previewSources[track.id]);
              return (
                <li
                  key={track.id}
                  className={cn(
                    "group px-1 py-2.5 transition-colors hover:bg-paper-light/50",
                    isPreview && "bg-gold-soft/30",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEditTrack(track.id)}
                          className="truncate text-left text-[12.5px] font-medium text-ink hover:text-accent"
                          title="Edit track"
                        >
                          {track.title}
                        </button>
                        {track.locked ? (
                          <IconLock
                            size={9}
                            className="shrink-0 text-accent"
                            aria-label="Locked"
                          />
                        ) : null}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[10px] tabular-nums text-ink-soft">
                        <span className="max-w-[130px] truncate">{track.artist}</span>
                        <span className="text-line-strong" aria-hidden="true">
                          /
                        </span>
                        <KeyTag>{track.key}</KeyTag>
                        <span>{formatBpm(track.bpm)} BPM</span>
                        <span>E{track.energy}</span>
                        <span className="text-ink-faint">{formatTimecode(track.durationSec)}</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => onPreviewTrack(track)}
                        disabled={!hasPreview}
                        title={hasPreview ? "Preview" : "Local audio file required"}
                        aria-label={`Preview ${track.title}`}
                        className="opacity-75 group-hover:opacity-100"
                      >
                        <IconPlay size={11} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => onEditTrack(track.id)}
                        title="Edit metadata"
                        aria-label={`Edit ${track.title}`}
                        className="opacity-75 group-hover:opacity-100"
                      >
                        <IconEdit size={11} />
                      </Button>
                      <Button
                        variant={added ? "ghost" : "secondary"}
                        size="sm"
                        onClick={() => planner.addTrackToSetlist(track.id)}
                        disabled={added}
                        title={added ? "In setlist" : "Add to setlist"}
                        aria-label={added ? "In setlist" : `Add ${track.title}`}
                        className="h-6 px-1.5 text-[9px]"
                      >
                        {added ? (
                          <>
                            <IconCheck size={9} />
                            In set
                          </>
                        ) : (
                          <>
                            <IconPlus size={10} />
                            Add
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {!isEmptyCrate ? (
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-line/60 pt-2 font-mono text-[9.5px] text-ink-faint">
          <span>{filtered.length} shown</span>
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Clear all saved crates, setlists, and settings?")) {
                planner.resetAll();
              }
            }}
            className="hover:text-rust hover:underline"
          >
            Clear all data
          </button>
        </div>
      ) : null}
    </Panel>
  );
}
