"use client";

import { DEFAULT_SCORING_SETTINGS, SCORING_PRESETS, normaliseWeights } from "@/lib/scoring";
import type { UsePlannerState } from "@/hooks/usePlannerState";
import { Button, Panel, PanelHeader, RangeControl, Toggle, cn } from "@/components/ui";
import { IconCheck, IconRefresh } from "@/components/icons";

export function ScoringPanel({ planner }: { planner: UsePlannerState }) {
  const { settings } = planner.state;
  const normalised = normaliseWeights(settings);
  const activePreset = SCORING_PRESETS.find(
    (preset) =>
      preset.settings.harmonicWeight === settings.harmonicWeight &&
      preset.settings.bpmWeight === settings.bpmWeight &&
      preset.settings.energyWeight === settings.energyWeight,
  );

  return (
    <Panel>
      <PanelHeader
        title="Weights"
        actions={
          <Button
            variant="ghost"
            size="icon"
            onClick={() => planner.updateSettings(DEFAULT_SCORING_SETTINGS)}
            title="Reset scoring defaults"
            aria-label="Reset scoring defaults"
          >
            <IconRefresh size={12} />
          </Button>
        }
      />

      <div className="space-y-5 pt-4">
        <div className="max-w-xl border-l border-accent/60 pl-3">
          <p className="font-mono text-[11px] leading-relaxed text-ink">
            H × {(normalised.harmonic * 100).toFixed(0)}% + B ×{" "}
            {(normalised.bpm * 100).toFixed(0)}% + E ×{" "}
            {(normalised.energy * 100).toFixed(0)}%
          </p>
          <p className="mt-1 text-[10.5px] leading-relaxed text-ink-faint">
            Severe key, tempo, or arc conflicts are capped at 59.5 so weak spots never hide
            inside a good average.
          </p>
        </div>

        <div>
          <p className="text-[11px] text-ink-faint">Presets</p>
          <div className="mt-1.5 border-t border-line/60">
            {SCORING_PRESETS.map((preset) => {
              const active = activePreset?.id === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => planner.applyPreset(preset.id)}
                  title={preset.description}
                  className={cn(
                    "flex w-full items-baseline justify-between gap-3 border-b border-line/60 py-2 text-left transition-colors",
                    active ? "text-ink" : "text-ink-soft hover:text-ink",
                  )}
                >
                  <span className="flex items-center gap-1.5 text-[12px]">
                    {preset.name}
                    {active ? <IconCheck size={10} className="text-accent" /> : null}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 font-mono text-[10px] tabular-nums",
                      active ? "text-accent" : "text-ink-faint",
                    )}
                  >
                    {preset.settings.harmonicWeight}/{preset.settings.bpmWeight}/
                    {preset.settings.energyWeight}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-x-8 gap-y-3 sm:grid-cols-3">
          <RangeControl
            label="Harmonic weight"
            value={settings.harmonicWeight}
            min={0}
            max={100}
            step={1}
            onChange={(value) => planner.updateSettings({ harmonicWeight: value })}
            display={`${settings.harmonicWeight}`}
          />
          <RangeControl
            label="Tempo weight"
            value={settings.bpmWeight}
            min={0}
            max={100}
            step={1}
            onChange={(value) => planner.updateSettings({ bpmWeight: value })}
            display={`${settings.bpmWeight}`}
          />
          <RangeControl
            label="Energy weight"
            value={settings.energyWeight}
            min={0}
            max={100}
            step={1}
            onChange={(value) => planner.updateSettings({ energyWeight: value })}
            display={`${settings.energyWeight}`}
          />
        </div>

        <div className="space-y-3 border-t border-line/60 pt-4">
          <RangeControl
            label="BPM tolerance"
            value={settings.bpmTolerance}
            min={0.5}
            max={12}
            step={0.5}
            onChange={(value) => planner.updateSettings({ bpmTolerance: value })}
            display={`± ${settings.bpmTolerance.toFixed(1)}`}
            hint="Direct tempo difference treated as effectively matched."
          />
          <Toggle
            checked={settings.allowHalfDoubleTime}
            onChange={(checked) => planner.updateSettings({ allowHalfDoubleTime: checked })}
            label="Half / double time"
            description="Allow 64 ↔ 128 BPM style matches when scoring."
          />
        </div>
      </div>
    </Panel>
  );
}
