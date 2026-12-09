import type { SetlistAnalysis } from "@/lib/types";
import { formatBpm } from "@/lib/bpm";
import { Panel, PanelHeader, cn } from "@/components/ui";

const WIDTH = 940;
const HEIGHT = 300;
const MARGIN = { top: 40, right: 50, bottom: 40, left: 42 };
const PLOT_WIDTH = WIDTH - MARGIN.left - MARGIN.right;
const PLOT_HEIGHT = HEIGHT - MARGIN.top - MARGIN.bottom;

export function ArcChart({ analysis }: { analysis: SetlistAnalysis }) {
  const slots = analysis.slots;
  const weakCount = slots.filter(
    (slot) => slot.transition !== null && slot.transition.total < 60,
  ).length;

  if (slots.length === 0) return null;

  const count = slots.length;
  const step = PLOT_WIDTH / count;
  const xFor = (index: number): number => MARGIN.left + step * (index + 0.5);

  const bpms = slots.map((slot) => slot.track.bpm);
  const rawMin = Math.min(...bpms);
  const rawMax = Math.max(...bpms);
  const padding = Math.max(2, (rawMax - rawMin) * 0.18);
  const bpmMin = Math.floor(rawMin - padding);
  const bpmMax = Math.ceil(rawMax + padding);
  const bpmRange = Math.max(1, bpmMax - bpmMin);

  const energyY = (energy: number): number =>
    MARGIN.top + (1 - energy / 10) * PLOT_HEIGHT;
  const bpmY = (bpm: number): number =>
    MARGIN.top + (1 - (bpm - bpmMin) / bpmRange) * PLOT_HEIGHT;

  const energyPath = slots
    .map((slot, index) => `${index === 0 ? "M" : "L"}${xFor(index)},${energyY(slot.track.energy)}`)
    .join(" ");
  const bpmPath = slots
    .map((slot, index) => `${index === 0 ? "M" : "L"}${xFor(index)},${bpmY(slot.track.bpm)}`)
    .join(" ");
  const targetPath = slots
    .map(
      (slot, index) =>
        `${index === 0 ? "M" : "L"}${xFor(index)},${energyY(slot.targetEnergy)}`,
    )
    .join(" ");

  const bpmTicks = [bpmMax, Math.round((bpmMax + bpmMin) / 2), bpmMin];
  const barWidth = Math.min(34, step * 0.44);

  return (
    <Panel>
      <PanelHeader
        title="Energy & tempo arc"
        actions={
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "font-mono text-[11px]",
                weakCount > 0 ? "text-rust" : "text-olive",
              )}
            >
              {weakCount > 0 ? `${weakCount} weak blend${weakCount === 1 ? "" : "s"}` : "Clean arc"}
            </span>
            <span className="h-3 w-px bg-line" />
            <span className="font-mono text-[11px] text-ink-faint">
              {count.toString().padStart(2, "0")} slots
            </span>
          </div>
        }
      />
      <div className="overflow-x-auto px-2 pb-2 pt-1">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="h-auto min-w-[660px] w-full"
          role="img"
          aria-label="Energy and BPM chart across the setlist"
        >
          <rect
            x={MARGIN.left}
            y={MARGIN.top}
            width={PLOT_WIDTH}
            height={PLOT_HEIGHT}
            fill="#0D1016"
            stroke="#21252E"
            strokeWidth="1"
          />

          {slots.map((slot, index) => {
            if (!slot.transition || slot.transition.total >= 60) return null;
            const left = index === 0 ? MARGIN.left : xFor(index - 1);
            const right = xFor(index);
            return (
              <g key={`weak-${slot.index}`}>
                <rect
                  x={left}
                  y={MARGIN.top}
                  width={right - left}
                  height={PLOT_HEIGHT}
                  fill="#E11D48"
                  opacity="0.12"
                />
                <line
                  x1={left}
                  x2={right}
                  y1={MARGIN.top + 1}
                  y2={MARGIN.top + 1}
                  stroke="#E11D48"
                  strokeWidth="2.5"
                />
                <rect
                  x={(left + right) / 2 - 25}
                  y={MARGIN.top + PLOT_HEIGHT - 18}
                  width="50"
                  height="15"
                  fill="#BE123C"
                />
                <text
                  x={(left + right) / 2}
                  y={MARGIN.top + PLOT_HEIGHT - 7}
                  textAnchor="middle"
                  fill="#F4F1EA"
                  fontFamily="ui-monospace, Menlo, monospace"
                  fontWeight="700"
                  fontSize="8.5"
                >
                  {slot.transition.total.toFixed(0)} weak
                </text>
              </g>
            );
          })}

          {[0, 2, 4, 6, 8, 10].map((energy) => (
            <g key={`energy-grid-${energy}`}>
              <line
                x1={MARGIN.left}
                x2={MARGIN.left + PLOT_WIDTH}
                y1={energyY(energy)}
                y2={energyY(energy)}
                stroke="#21252E"
                strokeWidth={energy === 0 || energy === 10 ? "1" : "0.6"}
                strokeDasharray={energy === 0 || energy === 10 ? undefined : "2 5"}
              />
              <text
                x={MARGIN.left - 9}
                y={energyY(energy) + 3}
                textAnchor="end"
                fill="#A1A1AA"
                fontFamily="ui-monospace, Menlo, monospace"
                fontSize="9.5"
              >
                {energy}
              </text>
            </g>
          ))}

          {bpmTicks.map((tick) => (
            <text
              key={`bpm-tick-${tick}`}
              x={MARGIN.left + PLOT_WIDTH + 9}
              y={bpmY(tick) + 3}
              fill="#7DD3FC"
              fontFamily="ui-monospace, Menlo, monospace"
              fontSize="9.5"
            >
              {tick}
            </text>
          ))}

          <text
            x={8}
            y={MARGIN.top - 14}
            textAnchor="start"
            fill="#F59E0B"
            fontFamily="ui-monospace, Menlo, monospace"
            fontSize="8.5"
          >
            Energy
          </text>
          <text
            x={MARGIN.left + PLOT_WIDTH + 9}
            y={MARGIN.top - 14}
            fill="#7DD3FC"
            fontFamily="ui-monospace, Menlo, monospace"
            fontSize="8.5"
          >
            BPM
          </text>

          {slots.map((slot, index) => {
            const x = xFor(index) - barWidth / 2;
            const y = energyY(slot.track.energy);
            const height = MARGIN.top + PLOT_HEIGHT - y;
            return (
              <rect
                key={`bar-${slot.index}`}
                x={x}
                y={y}
                width={barWidth}
                height={height}
                fill="#F59E0B"
                opacity="0.16"
              />
            );
          })}

          <path
            d={targetPath}
            fill="none"
            stroke="#F4F1EA"
            strokeWidth="1.5"
            strokeDasharray="5 4"
            opacity="0.45"
          />

          <path d={energyPath} fill="none" stroke="#F59E0B" strokeWidth="2" />
          {slots.map((slot, index) => (
            <g key={`energy-dot-${slot.index}`}>
              <circle
                cx={xFor(index)}
                cy={energyY(slot.track.energy)}
                r="3.6"
                fill="#0D1016"
                stroke="#F59E0B"
                strokeWidth="1.8"
              />
              <title>
                {`#${index + 1} ${slot.track.artist} — ${slot.track.title} | BPM ${formatBpm(
                  slot.track.bpm,
                )} | ${slot.track.key} | Energy ${slot.track.energy}`}
              </title>
            </g>
          ))}

          <path d={bpmPath} fill="none" stroke="#7DD3FC" strokeWidth="1.5" opacity="0.9" />
          {slots.map((slot, index) => (
            <rect
              key={`bpm-dot-${slot.index}`}
              x={xFor(index) - 2.7}
              y={bpmY(slot.track.bpm) - 2.7}
              width="5.4"
              height="5.4"
              fill="#0D1016"
              stroke="#7DD3FC"
              strokeWidth="1.4"
            />
          ))}

          {slots.map((slot, index) => {
            const show = count <= 18 || index % Math.ceil(count / 18) === 0 || index === count - 1;
            if (!show) return null;
            return (
              <text
                key={`slot-label-${slot.index}`}
                x={xFor(index)}
                y={MARGIN.top + PLOT_HEIGHT + 16}
                textAnchor="middle"
                fill="#A1A1AA"
                fontFamily="ui-monospace, Menlo, monospace"
                fontSize="9.5"
              >
                {String(index + 1).padStart(2, "0")}
              </text>
            );
          })}

          <g transform={`translate(${MARGIN.left}, ${HEIGHT - 11})`}>
            <rect x="0" y="-6" width="8" height="8" fill="#F59E0B" opacity="0.7" />
            <text
              x="13"
              y="1"
              fill="#A1A1AA"
              fontFamily="ui-monospace, Menlo, monospace"
              fontSize="8.5"
            >
              Energy
            </text>
            <line x1="68" x2="84" y1="-2" y2="-2" stroke="#7DD3FC" strokeWidth="1.6" />
            <text
              x="89"
              y="1"
              fill="#A1A1AA"
              fontFamily="ui-monospace, Menlo, monospace"
              fontSize="8.5"
            >
              BPM
            </text>
            <line
              x1="128"
              x2="144"
              y1="-2"
              y2="-2"
              stroke="#F4F1EA"
              strokeWidth="1.5"
              strokeDasharray="4 3"
              opacity="0.5"
            />
            <text
              x="149"
              y="1"
              fill="#A1A1AA"
              fontFamily="ui-monospace, Menlo, monospace"
              fontSize="8.5"
            >
              Target arc
            </text>
            <rect x="224" y="-7" width="8" height="8" fill="#E11D48" opacity="0.4" />
            <text
              x="237"
              y="1"
              fill="#A1A1AA"
              fontFamily="ui-monospace, Menlo, monospace"
              fontSize="8.5"
            >
              Weak (&lt;60)
            </text>
          </g>
        </svg>
      </div>
    </Panel>
  );
}
