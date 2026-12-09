"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { copyTextToClipboard, downloadTextFile } from "@/lib/browser-download";
import { buildExportBundle, slugify } from "@/lib/export";
import type { UsePlannerState } from "@/hooks/usePlannerState";
import { Button, Panel, PanelHeader, cn } from "@/components/ui";
import { IconCheck, IconCopy, IconDownload } from "@/components/icons";

type ExportKind = "markdown" | "cueSheet" | "csv";

const FORMATS: Array<{
  kind: ExportKind;
  label: string;
  extension: string;
  mime: string;
  detail: string;
}> = [
  {
    kind: "markdown",
    label: "Markdown notes",
    extension: "md",
    mime: "text/markdown",
    detail: "Setlist table, transition notes, and weights",
  },
  {
    kind: "cueSheet",
    label: "Cue sheet",
    extension: "txt",
    mime: "text/plain",
    detail: "Timestamps, cue-in/out, BPM, Camelot key",
  },
  {
    kind: "csv",
    label: "CSV table",
    extension: "csv",
    mime: "text/csv",
    detail: "Spreadsheet-ready rows",
  },
];

export function ExportPanel({ planner }: { planner: UsePlannerState }) {
  const [copied, setCopied] = useState<ExportKind | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const build = useCallback(
    () =>
      buildExportBundle(
        planner.activeSetlist,
        planner.analysis,
        planner.state.settings,
        new Date(),
      ),
    [planner.activeSetlist, planner.analysis, planner.state.settings],
  );

  const copy = useCallback(
    async (kind: ExportKind, label: string) => {
      const bundle = build();
      const success = await copyTextToClipboard(bundle[kind]);
      if (success) {
        setCopied(kind);
        planner.setNotice(`${label} copied.`, "success");
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => setCopied(null), 1800);
      } else {
        planner.setNotice("Clipboard blocked by browser.", "error");
      }
    },
    [build, planner],
  );

  const download = useCallback(
    (kind: ExportKind, extension: string, mime: string, label: string) => {
      const bundle = build();
      downloadTextFile(`${bundle.filenameBase}.${extension}`, bundle[kind], mime);
      planner.setNotice(`${label} downloaded.`, "success");
    },
    [build, planner],
  );

  const slug = slugify(planner.activeSetlist.name);

  return (
    <Panel>
      <PanelHeader
        title="Export"
        actions={
          <span className="font-mono text-[10px] text-ink-faint">
            {slug} · {planner.analysis.slots.length} tracks
          </span>
        }
      />
      <ul className="mt-1 max-w-2xl">
        {FORMATS.map((format) => (
          <li
            key={format.kind}
            className="grid grid-cols-1 gap-2 border-b border-line/60 py-3 first:border-t sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
          >
            <div className="min-w-0">
              <p className="flex items-baseline gap-2">
                <span className="font-display text-[17px] leading-tight text-ink">
                  {format.label}
                </span>
                <span className="font-mono text-[10px] text-ink-faint">
                  .{format.extension}
                </span>
              </p>
              <p className="mt-0.5 text-[11.5px] text-ink-soft">{format.detail}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void copy(format.kind, format.label)}
                className={cn(copied === format.kind && "text-olive")}
              >
                {copied === format.kind ? <IconCheck size={12} /> : <IconCopy size={12} />}
                {copied === format.kind ? "Copied" : "Copy"}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  download(format.kind, format.extension, format.mime, format.label)
                }
              >
                <IconDownload size={12} />
                Download
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
