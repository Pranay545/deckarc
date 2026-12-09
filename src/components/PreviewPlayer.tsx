"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatBpm } from "@/lib/bpm";
import { formatTimecode } from "@/lib/tracks";
import type { PreviewSource, Track } from "@/lib/types";
import { formatMusicalKey } from "@/lib/camelot";
import { Button, cn } from "@/components/ui";
import { IconPause, IconPlay, IconSkipBack, IconX } from "@/components/icons";

const JUMP_SEC = 16;

function HardwareTag({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center border border-hardware-line bg-hardware px-1.5 py-0.5 font-mono text-[10px] tabular-nums leading-none text-hardware-ink",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function PreviewPlayer({
  track,
  source,
  onClose,
}: {
  track: Track;
  source: PreviewSource;
  onClose: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(track.durationSec);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "metadata";
    audio.src = source.url;
    audioRef.current = audio;
    setCurrentTime(0);
    setDuration(track.durationSec);
    setPlaying(false);
    setError(null);

    const onMetadata = (): void => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onTime = (): void => {
      setCurrentTime(audio.currentTime);
      if (track.cueOutSec !== null && audio.currentTime >= track.cueOutSec - 0.05) {
        audio.pause();
        audio.currentTime = track.cueOutSec;
        setCurrentTime(track.cueOutSec);
        setPlaying(false);
      }
    };
    const onEnded = (): void => setPlaying(false);
    const onError = (): void => {
      setError("Could not play this audio file in the browser.");
      setPlaying(false);
    };

    audio.addEventListener("loadedmetadata", onMetadata);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);
    if (audio.readyState >= 1) onMetadata();

    return () => {
      audio.pause();
      audio.removeEventListener("loadedmetadata", onMetadata);
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
      audio.removeAttribute("src");
      audio.load();
      audioRef.current = null;
    };
  }, [source.url, source.trackId, track.cueOutSec, track.durationSec]);

  const seekTo = useCallback(
    async (nextSec: number, autoPlay = false) => {
      const audio = audioRef.current;
      if (!audio) return;
      const maxSec = Math.max(
        0,
        (Number.isFinite(audio.duration) ? audio.duration : duration) - 0.2,
      );
      const clamped = Math.min(Math.max(0, nextSec), maxSec);
      audio.currentTime = clamped;
      setCurrentTime(clamped);
      if (autoPlay && !playing) {
        try {
          await audio.play();
          setPlaying(true);
          setError(null);
        } catch {
          setError("Press play to start audio.");
        }
      }
    },
    [duration, playing],
  );

  const togglePlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }
    try {
      await audio.play();
      setPlaying(true);
      setError(null);
    } catch {
      setError("Press play to start audio.");
      setPlaying(false);
    }
  }, [playing]);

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
      if (event.code === "Space") {
        event.preventDefault();
        void togglePlay();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        void seekTo(currentTime - 8, false);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        void seekTo(currentTime + 8, false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentTime, seekTo, togglePlay]);

  const progressMax = Math.max(1, duration || track.durationSec);
  const cueIn = track.cueInSec;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-hw-glow/60 bg-hardware shadow-lifted">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-2.5 px-4 py-2.5 sm:flex-row sm:items-center sm:gap-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3 sm:w-[26%]">
          <button
            type="button"
            onClick={() => void togglePlay()}
            aria-label={playing ? "Pause preview" : "Play preview"}
            className="flex h-9 w-9 shrink-0 items-center justify-center border border-hw-glow bg-hw-glow text-hardware transition-colors hover:bg-[#FBBF24] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hw-glow"
          >
            {playing ? <IconPause size={14} /> : <IconPlay size={14} />}
          </button>
          <div className="flex h-4 w-4 shrink-0 items-end gap-[2px]" aria-hidden="true">
            <span className={cn("w-[2.5px] bg-hw-glow transition-all", playing ? "h-4 meter-bar" : "h-1.5 opacity-40")} />
            <span className={cn("w-[2.5px] bg-hw-glow transition-all", playing ? "h-4 meter-bar meter-bar-2" : "h-2.5 opacity-40")} />
            <span className={cn("w-[2.5px] bg-hw-glow transition-all", playing ? "h-4 meter-bar meter-bar-3" : "h-1 opacity-40")} />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium text-hardware-ink">{track.title}</p>
            <p className="truncate font-mono text-[10px] text-[#A1A1AA]">
              {track.artist} · {source.fileName}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="w-10 shrink-0 text-right font-mono text-[11px] tabular-nums text-hw-glow">
            {formatTimecode(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={progressMax}
            step={0.1}
            value={Math.min(currentTime, progressMax)}
            onChange={(event) => void seekTo(Number(event.target.value), false)}
            className="seek-range w-full flex-1"
            aria-label="Seek preview"
          />
          <span className="w-10 shrink-0 font-mono text-[11px] tabular-nums text-[#A1A1AA]">
            {formatTimecode(duration)}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5 sm:justify-end">
          <HardwareTag>
            {formatBpm(track.bpm)} BPM
          </HardwareTag>
          <HardwareTag>
            {track.key} · {formatMusicalKey(track.key)}
          </HardwareTag>
          <Button
            variant="hardware"
            size="sm"
            onClick={() => void seekTo(cueIn, true)}
            title={`Jump to cue in (${formatTimecode(cueIn)})`}
          >
            <IconSkipBack size={11} />
            Cue
          </Button>
          <Button
            variant="hardware"
            size="sm"
            onClick={() => void seekTo(currentTime - JUMP_SEC, true)}
            title="Jump back 16 seconds"
          >
            −16s
          </Button>
          <Button
            variant="hardware"
            size="sm"
            onClick={() => void seekTo(currentTime + JUMP_SEC, true)}
            title="Jump ahead 16 seconds"
          >
            +16s
          </Button>
          <Button
            variant="hardware"
            size="sm"
            onClick={() => void seekTo(currentTime + JUMP_SEC * 2, true)}
            title="Jump ahead 32 seconds"
          >
            +32s
          </Button>
          <Button
            variant="hardware"
            size="icon"
            onClick={onClose}
            aria-label="Close preview player"
          >
            <IconX size={13} />
          </Button>
        </div>
      </div>
      {error ? (
        <div
          className="border-t border-rust/40 bg-[#2A121B] px-6 py-1 font-mono text-[11px] text-[#FDA4AF]"
          role="status"
        >
          {error}
        </div>
      ) : null}
    </div>
  );
}
