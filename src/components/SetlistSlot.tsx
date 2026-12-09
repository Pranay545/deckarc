"use client";

import { useState } from "react";
import { formatBpm } from "@/lib/bpm";
import { ALL_CAMELOT_KEYS, CAMELOT_MUSICAL_KEYS, formatMusicalKey } from "@/lib/camelot";
import { energyFitScore } from "@/lib/energy";
import { formatTimecode, playableDurationSec } from "@/lib/tracks";
import type { CamelotKey, SetlistSlotView, Track } from "@/lib/types";
import { Badge, Button, ScoreChip, Select, cn, inputClass } from "@/components/ui";
import {
  IconDown,
  IconEdit,
  IconLock,
  IconPlay,
  IconSliders,
  IconTrash,
  IconUnlock,
  IconUp,
  IconWarning,
} from "@/components/icons";

function EnergyMeter({ energy, target }: { energy: number; target: number }) {
  return (
    <div className="flex items-end gap-[3px]" aria-hidden="true">
      {Array.from({ length: 10 }, (_, index) => {
        const step = index + 1;
        const filled = step <= energy;
        return (
          <span
            key={step}
            className={cn(
              "w-[3.5px] transition-colors",
              filled
                ? step >= 8
                  ? "bg-accent"
                  : step >= 5
                    ? "bg-gold"
                    : "bg-sky"
                : "bg-line",
            )}
            style={{ height: `${6 + step * 1.1}px` }}
          />
        );
      })}
      <span className="ml-1.5 font-mono text-[11px] tabular-nums text-ink">
        {energy}
        <span className="text-ink-faint">/{target.toFixed(1)}</span>
      </span>
    </div>
  );
}

function warningLabels(slot: SetlistSlotView): Array<{ label: string; tone: "rust" | "gold" }> {
  if (!slot.transition) return [];
  const labels: Array<{ label: string; tone: "rust" | "gold" }> = [];
  if (slot.transition.harmonic.score < 30 || slot.transition.harmonic.relation === "tritone") {
    labels.push({ label: "Key clash", tone: "rust" });
  } else if (slot.transition.harmonic.score < 60) {
    labels.push({ label: "Key jump", tone: "gold" });
  }
  if (slot.transition.tempo.mode === "clash" || slot.transition.tempo.score < 35) {
    labels.push({ label: "Tempo clash", tone: "rust" });
  } else if (slot.transition.tempo.score < 60) {
    labels.push({ label: "Tempo stretch", tone: "gold" });
  }
  if (slot.transition.energy.fitScore < 45) {
    labels.push({ label: "Arc miss", tone: "rust" });
  }
  return labels;
}

/** Numeric field that commits on blur/Enter so clearing it never clamps mid-typing. */
function CommitNumber({
  label,
  value,
  step = 1,
  min,
  max,
  onCommit,
  className,
}: {
  label: string;
  value: number;
  step?: number;
  min?: number;
  max?: number;
  onCommit: (value: number) => void;
  className?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[10px] text-ink-faint">{label}</span>
      <input
        key={`${label}-${value}`}
        type="number"
        defaultValue={Number.isInteger(value) ? value : value.toFixed(1)}
        step={step}
        min={min}
        max={max}
        inputMode="decimal"
        className={cn(inputClass, "h-7 px-1.5 text-[11px] tabular-nums", className)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        onBlur={(event) => {
          const parsed = Number.parseFloat(event.currentTarget.value);
          if (Number.isFinite(parsed)) onCommit(parsed);
          else event.currentTarget.value = String(value);
        }}
      />
    </label>
  );
}

export function SetlistSlot({
  slot,
  isFirst,
  isLast,
  isCustomCurve,
  hasPreview,
  isPreviewing,
  isSelected,
  isWeakest,
  onSelect,
  onMove,
  onRemove,
  onToggleLock,
  onEdit,
  onPreview,
  onSetCustomTarget,
  onUpdateTrack,
}: {
  slot: SetlistSlotView;
  isFirst: boolean;
  isLast: boolean;
  isCustomCurve: boolean;
  hasPreview: boolean;
  isPreviewing: boolean;
  isSelected: boolean;
  isWeakest: boolean;
  onSelect: () => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
  onToggleLock: () => void;
  onEdit: () => void;
  onPreview: () => void;
  onSetCustomTarget: (value: number) => void;
  onUpdateTrack: (patch: Partial<Omit<Track, "id">>) => void;
}) {
  const [adjusting, setAdjusting] = useState(false);
  const { track, transition } = slot;
  const weak = transition !== null && transition.total < 60;
  const fit = energyFitScore(track.energy, slot.targetEnergy);
  const warnings = warningLabels(slot);
  const playable = playableDurationSec(track);

  const tempoMode = transition?.tempo.mode;
  const effectiveBpm =
    transition && (tempoMode === "half-time" || tempoMode === "double-time")
      ? track.bpm * transition.tempo.playbackFactor
      : null;

  return (
    <li
      data-slot-index={slot.index}
      className={cn(
        "slot-enter relative py-4 transition-colors",
        isSelected && "bg-accent/[0.035]",
        isPreviewing && "bg-gold/[0.04]",
      )}
    >
      {isFirst ? (
        <div className="mb-2 flex flex-wrap items-center gap-2 pl-[44px]">
          <Badge tone="olive">Opener</Badge>
          <span className="font-mono text-[10px] text-ink-faint">
            target {slot.targetEnergy.toFixed(1)} · fit {fit.toFixed(0)}
          </span>
        </div>
      ) : transition ? (
        <div
          className={cn(
            "mb-3 ml-[44px] border-l pl-3",
            weak ? "border-rust" : "border-accent",
          )}
        >
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <ScoreChip score={transition.total} suffix="/100" />
            <p
              className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink"
              title={transition.summary}
            >
              {transition.summary}
            </p>
            <div className="hidden shrink-0 gap-1.5 font-mono text-[10px] tabular-nums text-ink-faint md:flex">
              <span>H {transition.harmonic.score.toFixed(0)}</span>
              <span>·</span>
              <span>B {transition.tempo.score.toFixed(0)}</span>
              <span>·</span>
              <span>E {transition.energy.score.toFixed(0)}</span>
            </div>
            {warnings.map((warning) => (
              <Badge key={warning.label} tone={warning.tone} className="px-1.5 py-0.5 text-[9px]">
                <IconWarning size={9} />
                {warning.label}
              </Badge>
            ))}
          </div>
          {transition.warnings.length > 0 ? (
            <p className="mt-1 font-mono text-[10px] leading-relaxed text-rust">
              {transition.warnings.join(" ")}
            </p>
          ) : (
            <p className="mt-1 font-mono text-[10px] text-ink-faint">
              {transition.tempo.label} · {transition.energy.label} · target{" "}
              {slot.targetEnergy.toFixed(1)}
            </p>
          )}
        </div>
      ) : null}

      <article
        onClick={onSelect}
        className={cn(
          "group relative -mx-2 cursor-default px-2 py-1 transition-colors",
          track.locked && "bg-paper/30",
        )}
      >
        <div className="flex">
          <div className="flex w-9 shrink-0 flex-col items-center gap-2 pt-0.5">
            <span
              className={cn(
                "font-mono text-[15px] font-semibold leading-none tabular-nums transition-colors",
                isSelected ? "text-accent" : "text-ink-faint",
              )}
            >
              {String(slot.index + 1).padStart(2, "0")}
            </span>
            {track.locked ? (
              <span title="Locked slot">
                <IconLock size={11} className="text-accent" />
              </span>
            ) : (
              <span className="h-2.5 w-px bg-line-strong" />
            )}
          </div>

          <div className="min-w-0 flex-1 pl-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={onEdit}
                  className="block max-w-full truncate text-left text-[13.5px] font-semibold leading-snug text-ink transition-colors hover:text-accent"
                  title="Edit track"
                >
                  {track.title}
                </button>
                <p className="mt-0.5 truncate font-mono text-[10.5px] text-ink-soft">
                  {track.artist}
                  <span className="mx-1.5 text-line-strong">/</span>
                  {track.source === "local-file" ? "local" : track.source}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {isWeakest ? <Badge tone="rust">Weak spot</Badge> : null}
                {track.locked ? <Badge tone="gold">Locked</Badge> : null}
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onToggleLock}
                  aria-label={track.locked ? "Unlock slot" : "Lock slot"}
                  title={track.locked ? "Unlock slot" : "Lock slot for Auto-Arrange"}
                >
                  {track.locked ? <IconUnlock size={12} /> : <IconLock size={12} />}
                </Button>
              </div>
            </div>

            <div className="mt-2.5 grid grid-cols-2 items-center gap-2 border-y border-line/70 py-2 sm:grid-cols-[80px_120px_minmax(0,1fr)]">
              <div>
                <p className="text-[9.5px] text-ink-faint">BPM</p>
                <p className="font-mono text-[13px] font-medium leading-tight tabular-nums text-gold">
                  {formatBpm(track.bpm)}
                </p>
                {effectiveBpm !== null ? (
                  <p
                    className="font-mono text-[9px] tabular-nums text-ink-faint"
                    title={`Half/double-time match — plays like ${formatBpm(effectiveBpm)} BPM against the previous track`}
                  >
                    ≈ {formatBpm(effectiveBpm)} eff
                  </p>
                ) : null}
              </div>
              <div>
                <p className="text-[9.5px] text-ink-faint">Key</p>
                <p className="font-mono text-[13px] font-medium leading-tight tabular-nums text-sky">
                  {track.key}
                  <span className="ml-1 text-[10px] text-ink-faint">
                    {formatMusicalKey(track.key)}
                  </span>
                </p>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <p className="text-[9.5px] text-ink-faint">Energy / target</p>
                <div className="flex items-center justify-between gap-2">
                  <EnergyMeter energy={track.energy} target={slot.targetEnergy} />
                  {isCustomCurve ? (
                    <label className="flex items-center gap-1">
                      <span className="sr-only">Custom target energy for slot {slot.index + 1}</span>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        step={0.1}
                        value={slot.targetEnergy}
                        onChange={(event) => onSetCustomTarget(Number(event.target.value))}
                        className={cn(inputClass, "h-6 w-14 px-1 text-[11px]")}
                      />
                    </label>
                  ) : (
                    <span className="font-mono text-[10px] tabular-nums text-ink-faint">
                      fit {fit.toFixed(0)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {track.notes.trim() ? (
              <p
                className="mt-2 text-[11.5px] leading-relaxed text-ink-soft"
                title={track.notes}
              >
                {track.notes}
              </p>
            ) : null}

            {adjusting ? (
              <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-line/70 pt-2.5 sm:grid-cols-4">
                <CommitNumber
                  label="BPM"
                  value={track.bpm}
                  min={20}
                  max={300}
                  step={0.1}
                  onCommit={(value) => onUpdateTrack({ bpm: value })}
                />
                <label className="block min-w-0">
                  <span className="mb-1 block text-[10px] text-ink-faint">Key</span>
                  <Select
                    value={track.key}
                    onChange={(event) =>
                      onUpdateTrack({ key: event.target.value as CamelotKey })
                    }
                    aria-label={`Camelot key for ${track.title}`}
                    className="h-7 px-1.5 text-[11px]"
                  >
                    {ALL_CAMELOT_KEYS.map((key) => (
                      <option key={key} value={key}>
                        {key} · {CAMELOT_MUSICAL_KEYS[key]}
                      </option>
                    ))}
                  </Select>
                </label>
                <label className="block min-w-0">
                  <span className="mb-1 block text-[10px] text-ink-faint">Energy</span>
                  <Select
                    value={track.energy}
                    onChange={(event) =>
                      onUpdateTrack({ energy: Number(event.target.value) })
                    }
                    aria-label={`Energy for ${track.title}`}
                    className="h-7 px-1.5 text-[11px]"
                  >
                    {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
                      <option key={value} value={value}>
                        {value} / 10
                      </option>
                    ))}
                  </Select>
                </label>
                <CommitNumber
                  label="Cue in"
                  value={track.cueInSec}
                  min={0}
                  step={0.1}
                  onCommit={(value) => onUpdateTrack({ cueInSec: value })}
                />
              </div>
            ) : null}

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onPreview}
                  disabled={!hasPreview}
                  title={hasPreview ? "Preview this track" : "Preview unavailable for this track"}
                  className="h-7 px-2"
                >
                  <IconPlay size={10} />
                  Preview
                </Button>
                <Button variant="ghost" size="sm" onClick={onEdit} className="h-7 px-2">
                  <IconEdit size={10} />
                  Edit
                </Button>
                <Button
                  variant={adjusting ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setAdjusting((value) => !value)}
                  className="h-7 px-2"
                  aria-expanded={adjusting}
                  title="Quick-edit BPM, key, energy, and cue"
                >
                  <IconSliders size={10} />
                  Tune
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onMove(-1)}
                  disabled={isFirst}
                  aria-label="Move slot up"
                  title="Move up"
                  className="h-7 px-1.5"
                >
                  <IconUp size={11} />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onMove(1)}
                  disabled={isLast}
                  aria-label="Move slot down"
                  title="Move down"
                  className="h-7 px-1.5"
                >
                  <IconDown size={11} />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onRemove}
                  aria-label="Remove from setlist"
                  title="Remove from setlist"
                  className="h-7 px-1.5 text-rust hover:text-rust"
                >
                  <IconTrash size={10} />
                </Button>
              </div>
              <div className="flex items-center gap-2 font-mono text-[10px] tabular-nums text-ink-faint">
                <span>cue {formatTimecode(track.cueInSec)}</span>
                <span className="h-2.5 w-px bg-line" />
                <span>{formatTimecode(playable)} play</span>
              </div>
            </div>
          </div>
        </div>
      </article>
    </li>
  );
}
