"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { CAMELOT_MUSICAL_KEYS, ALL_CAMELOT_KEYS, isCamelotKey } from "@/lib/camelot";
import { formatTimecode } from "@/lib/tracks";
import type { CamelotKey, Track } from "@/lib/types";
import {
  Badge,
  Button,
  Field,
  Select,
  TextInput,
  Toggle,
  cn,
  inputClass,
} from "@/components/ui";
import { IconLock, IconMusic, IconX } from "@/components/icons";

function toInputNumber(value: number, decimals = 1): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(decimals).replace(/0+$/, "").replace(/\.$/, "");
}

export function TrackEditor({
  track,
  onSave,
  onClose,
}: {
  track: Track;
  onSave: (patch: Partial<Omit<Track, "id">>) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(track.title);
  const [artist, setArtist] = useState(track.artist);
  const [bpm, setBpm] = useState(toInputNumber(track.bpm));
  const [key, setKey] = useState<CamelotKey>(track.key);
  const [energy, setEnergy] = useState(track.energy);
  const [duration, setDuration] = useState(toInputNumber(track.durationSec));
  const [cueIn, setCueIn] = useState(toInputNumber(track.cueInSec));
  const [cueOut, setCueOut] = useState(
    track.cueOutSec === null ? "" : toInputNumber(track.cueOutSec),
  );
  const [notes, setNotes] = useState(track.notes);
  const [locked, setLocked] = useState(track.locked);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  const previewDuration = useMemo(() => {
    const durationValue = Number(duration);
    const cueInValue = Number(cueIn);
    const cueOutValue = cueOut.trim() === "" ? durationValue : Number(cueOut);
    if (
      !Number.isFinite(durationValue) ||
      !Number.isFinite(cueInValue) ||
      !Number.isFinite(cueOutValue)
    ) {
      return "—";
    }
    return formatTimecode(Math.max(0, cueOutValue - cueInValue));
  }, [cueIn, cueOut, duration]);

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    const bpmValue = Number(bpm);
    const durationValue = Number(duration);
    const cueInValue = Number(cueIn);
    const cueOutValue = cueOut.trim() === "" ? null : Number(cueOut);

    if (!title.trim()) nextErrors.title = "Title is required.";
    if (!Number.isFinite(bpmValue) || bpmValue < 20 || bpmValue > 300) {
      nextErrors.bpm = "BPM must be between 20 and 300.";
    }
    if (!Number.isFinite(durationValue) || durationValue < 1) {
      nextErrors.duration = "Duration must be at least 1 second.";
    }
    if (!Number.isFinite(cueInValue) || cueInValue < 0) {
      nextErrors.cueIn = "Cue-in must be zero or greater.";
    }
    if (cueInValue >= durationValue) {
      nextErrors.cueIn = "Cue-in must fall before the end of the track.";
    }
    if (
      cueOutValue !== null &&
      (!Number.isFinite(cueOutValue) ||
        cueOutValue <= cueInValue ||
        cueOutValue > durationValue)
    ) {
      nextErrors.cueOut = "Cue-out must be after cue-in and inside the track.";
    }
    if (!Number.isInteger(energy) || energy < 1 || energy > 10) {
      nextErrors.energy = "Energy must be a whole number from 1 to 10.";
    }
    if (!isCamelotKey(key)) {
      nextErrors.key = "Choose a valid Camelot key.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    onSave({
      title: title.trim(),
      artist: artist.trim() || "Unknown Artist",
      bpm: bpmValue,
      key,
      energy,
      durationSec: durationValue,
      cueInSec: cueInValue,
      cueOutSec: cueOutValue,
      locked,
      notes,
    });
    onClose();
  };

  const reset = (): void => {
    setTitle(track.title);
    setArtist(track.artist);
    setBpm(toInputNumber(track.bpm));
    setKey(track.key);
    setEnergy(track.energy);
    setDuration(toInputNumber(track.durationSec));
    setCueIn(toInputNumber(track.cueInSec));
    setCueOut(track.cueOutSec === null ? "" : toInputNumber(track.cueOutSec));
    setNotes(track.notes);
    setLocked(track.locked);
    setErrors({});
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-paper-deep/85 p-0 backdrop-blur-[2px] sm:items-center sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="track-editor-title"
        className="max-h-[94vh] w-full max-w-2xl overflow-y-auto border border-line-strong bg-paper-light shadow-lifted"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line bg-paper-deep/60 px-4 py-3.5">
          <div className="min-w-0">
            <p className="text-[11px] text-ink-faint">
              Track editor · {track.source.replace("-", " ")}
            </p>
            <h2
              id="track-editor-title"
              className="mt-0.5 truncate font-display text-[24px] leading-tight text-ink"
            >
              {track.title}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <Badge tone="gold">{toInputNumber(track.bpm)} BPM</Badge>
              <Badge tone="sky">
                {track.key} · {CAMELOT_MUSICAL_KEYS[track.key]}
              </Badge>
              <Badge tone="neutral">Energy {track.energy}</Badge>
              {track.locked ? (
                <Badge tone="ink">
                  <IconLock size={9} /> Locked
                </Badge>
              ) : null}
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close editor">
            <IconX size={16} />
          </Button>
        </div>

        <form onSubmit={submit} className="space-y-4 px-4 py-4">
          <div className="grid gap-3 sm:grid-cols-[1.45fr_1fr]">
            <Field label="Title" hint="required">
              <TextInput
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className={errors.title ? "border-rust" : undefined}
                maxLength={240}
                autoFocus
              />
              {errors.title ? (
                <p className="mt-1 font-mono text-[10px] text-rust">{errors.title}</p>
              ) : null}
            </Field>
            <Field label="Artist">
              <TextInput
                value={artist}
                onChange={(event) => setArtist(event.target.value)}
                maxLength={240}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="BPM" hint="20–300">
              <TextInput
                value={bpm}
                onChange={(event) => setBpm(event.target.value)}
                inputMode="decimal"
                className={cn("tabular-nums", errors.bpm ? "border-rust" : undefined)}
              />
              {errors.bpm ? (
                <p className="mt-1 font-mono text-[10px] text-rust">{errors.bpm}</p>
              ) : null}
            </Field>
            <Field label="Camelot key">
              <Select
                value={key}
                onChange={(event) => setKey(event.target.value as CamelotKey)}
                className={errors.key ? "border-rust" : undefined}
              >
                {ALL_CAMELOT_KEYS.map((camelotKey) => (
                  <option key={camelotKey} value={camelotKey}>
                    {camelotKey} · {CAMELOT_MUSICAL_KEYS[camelotKey]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Duration" hint="seconds">
              <TextInput
                value={duration}
                onChange={(event) => setDuration(event.target.value)}
                inputMode="decimal"
                className={cn("tabular-nums", errors.duration ? "border-rust" : undefined)}
              />
              {errors.duration ? (
                <p className="mt-1 font-mono text-[10px] text-rust">{errors.duration}</p>
              ) : null}
            </Field>
            <Field label="Energy" hint="1–10">
              <div className="flex h-8 items-center gap-2 border border-line bg-paper-light px-2">
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={energy}
                  onChange={(event) => setEnergy(Number(event.target.value))}
                  className="arc-range w-full"
                  aria-label="Energy"
                />
                <span className="w-3 font-mono text-[12px] tabular-nums text-ink">{energy}</span>
              </div>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <Field label="Cue in" hint="seconds from file start">
              <TextInput
                value={cueIn}
                onChange={(event) => setCueIn(event.target.value)}
                inputMode="decimal"
                className={cn("tabular-nums", errors.cueIn ? "border-rust" : undefined)}
              />
              {errors.cueIn ? (
                <p className="mt-1 font-mono text-[10px] text-rust">{errors.cueIn}</p>
              ) : null}
            </Field>
            <Field label="Cue out" hint="blank = end">
              <TextInput
                value={cueOut}
                onChange={(event) => setCueOut(event.target.value)}
                inputMode="decimal"
                placeholder="End of track"
                className={cn("tabular-nums", errors.cueOut ? "border-rust" : undefined)}
              />
              {errors.cueOut ? (
                <p className="mt-1 font-mono text-[10px] text-rust">{errors.cueOut}</p>
              ) : null}
            </Field>
            <div className="flex flex-col justify-end pb-1">
              <span className="mb-1 text-[10px] text-ink-faint">Playable</span>
              <Badge tone="olive" className="h-8 justify-center px-2 text-[12px]">
                {previewDuration}
              </Badge>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
            <Field label="Mixing notes" hint="saved with this track">
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={4}
                maxLength={2000}
                className={cn(inputClass, "h-auto py-2 leading-relaxed")}
              />
            </Field>
            <div className="space-y-2">
              <Toggle
                checked={locked}
                onChange={setLocked}
                label="Lock in setlist"
                description="Auto-Arrange keeps this track at its current slot."
              />
              <div className="border-l border-line-strong pl-2.5">
                <p className="text-[10px] text-ink-faint">Source</p>
                <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] capitalize text-ink">
                  <IconMusic size={11} />
                  {track.source.replace("-", " ")}
                </p>
                {track.fileFingerprint ? (
                  <p
                    className="mt-1 truncate font-mono text-[9.5px] text-ink-faint"
                    title={track.fileFingerprint}
                  >
                    {track.fileFingerprint}
                  </p>
                ) : (
                  <p className="mt-1 font-mono text-[9.5px] text-ink-faint">
                    No source file fingerprint
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <Button variant="ghost" size="sm" onClick={reset}>
              Revert edits
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" type="submit">
                Save track
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
