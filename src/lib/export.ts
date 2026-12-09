import { formatMusicalKey } from "./camelot";
import { formatBpm } from "./bpm";
import { ENERGY_CURVE_LABELS } from "./energy";
import { playableDurationSec, formatDurationLong, formatTimecode } from "./tracks";
import type {
  ScoringSettings,
  Setlist,
  SetlistAnalysis,
  Track,
  TransitionEvaluation,
} from "./types";

export interface TimelineEntry {
  index: number;
  track: Track;
  startSec: number;
  endSec: number;
  targetEnergy: number;
  arcLabel: string;
  transition: TransitionEvaluation | null;
}

export interface ExportBundle {
  filenameBase: string;
  markdown: string;
  cueSheet: string;
  csv: string;
}

export function buildTimeline(analysis: SetlistAnalysis): TimelineEntry[] {
  let cursor = 0;
  return analysis.slots.map((slot) => {
    const playable = playableDurationSec(slot.track);
    const entry: TimelineEntry = {
      index: slot.index,
      track: slot.track,
      startSec: cursor,
      endSec: cursor + playable,
      targetEnergy: slot.targetEnergy,
      arcLabel: slot.arcLabel,
      transition: slot.transition,
    };
    cursor += playable;
    return entry;
  });
}

function cleanInline(value: string): string {
  return value.replace(/\r?\n/g, " ").replace(/\s+/g, " ").trim();
}

function escapeMarkdownTableCell(value: string): string {
  return cleanInline(value).replace(/\|/g, "\\|");
}

function pad(value: number, length: number): string {
  return String(value).padStart(length, "0");
}

function formatDateStamp(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`;
}

export function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/[\s_]+/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 60) || "setlist"
  );
}

function transitionCell(transition: TransitionEvaluation | null): string {
  if (!transition) return "—";
  return `${transition.total.toFixed(1)}/100`;
}

function warningsText(evaluation: TransitionEvaluation | null): string {
  if (!evaluation || evaluation.warnings.length === 0) return "";
  return evaluation.warnings.join(" ");
}

export function buildMarkdownNotes(
  setlist: Setlist,
  analysis: SetlistAnalysis,
  settings: ScoringSettings,
  generatedAt = new Date(),
): string {
  const timeline = buildTimeline(analysis);
  const { stats } = analysis;
  const lines: string[] = [];

  lines.push(`# ${cleanInline(setlist.name)}`);
  lines.push("");
  lines.push(
    `_Generated ${generatedAt.toISOString()} · Setlist Arc Planner_`,
  );
  lines.push("");
  lines.push(
    `**${stats.trackCount} tracks** · ${formatDurationLong(stats.totalRuntimeSec)} runtime · ` +
      `avg ${formatBpm(stats.averageBpm)} BPM · overall ${stats.overallScore.toFixed(1)}/100`,
  );
  lines.push("");
  lines.push(`**Arc:** ${ENERGY_CURVE_LABELS[setlist.curve]}`);
  lines.push(
    `**Weights:** harmonic ${settings.harmonicWeight}% · BPM ${settings.bpmWeight}% · ` +
      `energy ${settings.energyWeight}% · ±${formatBpm(settings.bpmTolerance)} BPM tolerance · ` +
      `${settings.allowHalfDoubleTime ? "half/double-time allowed" : "no half/double-time"}`,
  );
  lines.push("");
  lines.push("| # | Start | Track | BPM | Camelot | Energy | Target | Transition |");
  lines.push("|---:|:------|:------|----:|:--------|-------:|-------:|-----------:|");

  for (const entry of timeline) {
    lines.push(
      `| ${entry.index + 1} | ${formatTimecode(entry.startSec)} | ` +
        `${escapeMarkdownTableCell(entry.track.artist)} — ${escapeMarkdownTableCell(
          entry.track.title,
        )} | ${formatBpm(entry.track.bpm)} | ${entry.track.key} (${formatMusicalKey(
          entry.track.key,
        )}) | ${entry.track.energy} | ${entry.targetEnergy.toFixed(1)} | ` +
        `${transitionCell(entry.transition)} |`,
    );
  }

  lines.push("");
  lines.push("## Transitions");
  lines.push("");

  const transitions = timeline.filter((entry) => entry.transition !== null);
  if (transitions.length === 0) {
    lines.push("_Add more tracks to see transition analysis._");
  } else {
    for (const entry of transitions) {
      const evaluation = entry.transition;
      if (!evaluation) continue;
      const previous = timeline[entry.index - 1];
      lines.push(
        `### ${entry.index} → ${entry.index + 1} · ${evaluation.total.toFixed(1)}/100`,
      );
      lines.push("");
      lines.push(
        `**${previous?.track.artist ?? "?"} — ${previous?.track.title ?? "?"}** → ` +
          `**${entry.track.artist} — ${entry.track.title}**`,
      );
      lines.push("");
      lines.push(`- ${evaluation.summary}`);
      lines.push(
        `- Harmonic ${evaluation.harmonic.score.toFixed(1)} · Tempo ` +
          `${evaluation.tempo.score.toFixed(1)} · Energy ${evaluation.energy.score.toFixed(1)}`,
      );
      if (evaluation.warnings.length > 0) {
        lines.push(`- ⚠ ${evaluation.warnings.join(" ")}`);
      }
      lines.push("");
    }
  }

  const noted = timeline.filter((entry) => entry.track.notes.trim().length > 0);
  lines.push("## Track Notes");
  lines.push("");
  if (noted.length === 0) {
    lines.push("_No track notes._");
  } else {
    for (const entry of noted) {
      lines.push(
        `- **${entry.index + 1}. ${cleanInline(entry.track.artist)} — ${cleanInline(
          entry.track.title,
        )}:** ${cleanInline(entry.track.notes)}`,
      );
    }
  }
  lines.push("");
  lines.push(
    "> Automated BPM/key estimates are starting points, not gospel. Verify every cue and key by ear before a gig.",
  );
  lines.push("");

  return lines.join("\n");
}

export function buildCueSheet(
  setlist: Setlist,
  analysis: SetlistAnalysis,
  settings: ScoringSettings,
  generatedAt = new Date(),
): string {
  const timeline = buildTimeline(analysis);
  const { stats } = analysis;
  const rule = "=".repeat(78);
  const lines: string[] = [];

  lines.push(rule);
  lines.push(`SETLIST ARC PLANNER — ${cleanInline(setlist.name).toUpperCase()}`);
  lines.push(rule);
  lines.push(`Generated : ${generatedAt.toISOString()}`);
  lines.push(
    `Runtime   : ${formatDurationLong(stats.totalRuntimeSec)}   Tracks: ${stats.trackCount}   ` +
      `Avg BPM: ${formatBpm(stats.averageBpm)}   Arc: ${ENERGY_CURVE_LABELS[setlist.curve]}`,
  );
  lines.push(
    `Score     : transitions ${stats.transitionScore.toFixed(1)}/100 · arc fit ` +
      `${stats.arcFitScore.toFixed(1)}/100 · overall ${stats.overallScore.toFixed(1)}/100`,
  );
  lines.push(
    `Weights   : H ${settings.harmonicWeight}% / B ${settings.bpmWeight}% / E ` +
      `${settings.energyWeight}%   Tolerance: ±${formatBpm(settings.bpmTolerance)} BPM   ` +
      `Half/double: ${settings.allowHalfDoubleTime ? "ON" : "OFF"}`,
  );
  lines.push("");

  for (const entry of timeline) {
    const track = entry.track;
    const cueOut = track.cueOutSec ?? track.durationSec;
    lines.push(
      `${pad(entry.index + 1, 2)}  ${formatTimecode(entry.startSec)}–${formatTimecode(
        entry.endSec,
      )}  ${cleanInline(track.artist)} — ${cleanInline(track.title)}`,
    );
    lines.push(
      `    BPM ${formatBpm(track.bpm).padStart(6)}  KEY ${track.key} ${formatMusicalKey(
        track.key,
      ).padEnd(4)}  ENERGY ${track.energy}/10  TARGET ${entry.targetEnergy
        .toFixed(1)
        .padStart(4)}  LENGTH ${formatTimecode(playableDurationSec(track))}`,
    );
    lines.push(
      `    CUE IN ${formatTimecode(track.cueInSec)}  CUE OUT ${formatTimecode(
        cueOut,
      )}  FILE ${formatTimecode(track.durationSec)}`,
    );
    if (entry.transition) {
      lines.push(
        `    TRANSITION ${entry.transition.total.toFixed(1).padStart(5)}/100  ` +
          `${entry.transition.summary}`,
      );
      if (entry.transition.warnings.length > 0) {
        lines.push(`    ⚠ ${entry.transition.warnings.join(" ")}`);
      }
    } else {
      lines.push("    TRANSITION  —  (set opener)");
    }
    if (track.notes.trim()) {
      lines.push(`    NOTES: ${cleanInline(track.notes)}`);
    }
    lines.push("");
  }

  lines.push(rule);
  lines.push(
    "Verify automated BPM/key analysis by ear. Times are relative to the start of the set.",
  );
  lines.push(rule);

  return lines.join("\n");
}

/** RFC 4180 escaping plus a spreadsheet-formula injection guard. */
export function escapeCsvField(value: string | number | boolean | null): string {
  if (value === null) return "";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildCsv(
  setlist: Setlist,
  analysis: SetlistAnalysis,
  settings: ScoringSettings,
  generatedAt = new Date(),
): string {
  const timeline = buildTimeline(analysis);
  const header = [
    "index",
    "start_sec",
    "start_timecode",
    "end_sec",
    "end_timecode",
    "artist",
    "title",
    "bpm",
    "camelot_key",
    "musical_key",
    "energy",
    "target_energy",
    "duration_sec",
    "cue_in_sec",
    "cue_out_sec",
    "play_sec",
    "transition_score",
    "transition_reason",
    "warnings",
    "locked",
    "notes",
    "source",
    "file_fingerprint",
    "setlist",
    "arc_curve",
    "generated_at",
    "harmonic_weight",
    "bpm_weight",
    "energy_weight",
    "bpm_tolerance",
    "allow_half_double_time",
  ];

  const rows: string[] = [header.map((field) => escapeCsvField(field)).join(",")];

  for (const entry of timeline) {
    const track = entry.track;
    rows.push(
      [
        entry.index + 1,
        Math.round(entry.startSec * 10) / 10,
        formatTimecode(entry.startSec),
        Math.round(entry.endSec * 10) / 10,
        formatTimecode(entry.endSec),
        track.artist,
        track.title,
        track.bpm,
        track.key,
        formatMusicalKey(track.key),
        track.energy,
        entry.targetEnergy,
        track.durationSec,
        track.cueInSec,
        track.cueOutSec,
        Math.round(playableDurationSec(track) * 10) / 10,
        entry.transition ? entry.transition.total : "",
        entry.transition ? entry.transition.summary : "",
        warningsText(entry.transition),
        track.locked ? "true" : "false",
        track.notes,
        track.source,
        track.fileFingerprint ?? "",
        setlist.name,
        setlist.curve,
        generatedAt.toISOString(),
        settings.harmonicWeight,
        settings.bpmWeight,
        settings.energyWeight,
        settings.bpmTolerance,
        settings.allowHalfDoubleTime ? "true" : "false",
      ]
        .map((field) => escapeCsvField(field))
        .join(","),
    );
  }

  return `${rows.join("\r\n")}\r\n`;
}

export function buildExportBundle(
  setlist: Setlist,
  analysis: SetlistAnalysis,
  settings: ScoringSettings,
  generatedAt = new Date(),
): ExportBundle {
  return {
    filenameBase: `${slugify(setlist.name)}-${formatDateStamp(generatedAt)}`,
    markdown: buildMarkdownNotes(setlist, analysis, settings, generatedAt),
    cueSheet: buildCueSheet(setlist, analysis, settings, generatedAt),
    csv: buildCsv(setlist, analysis, settings, generatedAt),
  };
}
