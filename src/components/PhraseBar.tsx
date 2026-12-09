"use client";

import { useState } from "react";
import { Panel, PanelHeader, TextInput, cn } from "@/components/ui";

export function PhraseBar({ defaultBpm = 126 }: { defaultBpm?: number }) {
  const [bpmInput, setBpmInput] = useState(String(defaultBpm));
  const [bars, setBars] = useState(16);

  const bpm = Math.max(40, Math.min(240, Number.parseFloat(bpmInput) || defaultBpm || 126));
  // 4 beats per bar in standard 4/4 DJ phrasing
  const secondsPerBar = 240 / bpm;
  const phraseSec = bars * secondsPerBar;
  const twoPhrasesSec = phraseSec * 2;

  const fmt = (sec: number): string => {
    const mins = Math.floor(sec / 60);
    const rem = (sec % 60).toFixed(1).padStart(4, "0");
    return `${mins}:${rem}`;
  };

  return (
    <Panel>
      <PanelHeader title="Phrase & bar calculator" />
      <div className="pt-4">
        <div className="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-end">
          <label className="block">
            <span className="mb-1 block text-[10px] text-ink-faint">BPM</span>
            <TextInput
              value={bpmInput}
              onChange={(event) => setBpmInput(event.target.value)}
              inputMode="decimal"
              aria-label="Calculator BPM"
            />
          </label>
          <div>
            <span className="mb-1 block text-[10px] text-ink-faint">Phrase length</span>
            <div className="flex">
              {[8, 16, 32].map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setBars(option)}
                  className={cn(
                    "h-8 min-w-[58px] border-b-2 px-2 font-mono text-[11px] transition-colors",
                    bars === option
                      ? "border-accent text-accent"
                      : "border-line text-ink-soft hover:text-ink",
                  )}
                >
                  {option} bars
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 border-t border-line/60">
          <div className="py-3">
            <p className="text-[10px] text-ink-faint">1 bar (4 beats)</p>
            <p className="mt-1 font-mono text-[20px] tabular-nums text-ink">
              {secondsPerBar.toFixed(2)}s
            </p>
          </div>
          <div className="border-l border-line/60 py-3 pl-4">
            <p className="text-[10px] text-ink-faint">{bars} bars</p>
            <p className="mt-1 font-mono text-[20px] tabular-nums text-gold">
              {fmt(phraseSec)}
            </p>
          </div>
          <div className="border-l border-line/60 py-3 pl-4">
            <p className="text-[10px] text-ink-faint">{bars * 2} bars</p>
            <p className="mt-1 font-mono text-[20px] tabular-nums text-sky">
              {fmt(twoPhrasesSec)}
            </p>
          </div>
        </div>

        <p className="mt-2 text-[10.5px] text-ink-faint">
          4/4 assumed. Most house and techno phrases land on 8, 16, or 32 bars.
        </p>
      </div>
    </Panel>
  );
}
