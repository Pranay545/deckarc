import { formatDurationLong } from "@/lib/tracks";
import type { SetlistAnalysis } from "@/lib/types";
import type { StorageStatus } from "@/hooks/usePlannerState";
import { cn } from "@/components/ui";

const statusCopy: Record<StorageStatus, { label: string; dot: string }> = {
  loading: { label: "Loading", dot: "bg-ink-faint" },
  saved: { label: "Saved", dot: "bg-olive" },
  error: { label: "Storage full", dot: "bg-rust" },
  unavailable: { label: "Session only", dot: "bg-gold" },
};

export function Header({
  storageStatus,
  stats,
  setlistName,
  isPlaying = false,
}: {
  storageStatus: StorageStatus;
  stats: SetlistAnalysis["stats"];
  setlistName: string;
  isPlaying?: boolean;
}) {
  const status = statusCopy[storageStatus];

  return (
    <header className="border-b border-line/80">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-x-8 gap-y-3 px-4 py-4 sm:px-8">
        <div className="flex min-w-0 items-center gap-3.5">
          <span
            className={cn(
              "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full vinyl-grooves",
              isPlaying && "animate-platter",
            )}
            aria-hidden="true"
          >
            <span className="h-3.5 w-3.5 rounded-full vinyl-label" />
            <span className="absolute h-1 w-1 rounded-full bg-paper-deep" />
          </span>
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h1 className="font-display text-[27px] font-semibold leading-none tracking-[-0.01em] text-ink">
              DECKARC
            </h1>
            <span
              className="max-w-[230px] truncate text-[12px] text-ink-faint"
              title={setlistName}
            >
              {setlistName}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-[11px] tabular-nums text-ink-soft">
          <span>
            <strong className="font-medium text-ink">{stats.trackCount}</strong>{" "}
            {stats.trackCount === 1 ? "track" : "tracks"}
          </span>
          <span className="h-3 w-px bg-line" aria-hidden="true" />
          <span>{formatDurationLong(stats.totalRuntimeSec)}</span>
          {stats.trackCount > 0 ? (
            <>
              <span className="h-3 w-px bg-line" aria-hidden="true" />
              <span>
                Score{" "}
                <strong className="font-medium text-accent">
                  {stats.overallScore.toFixed(0)}
                </strong>
              </span>
            </>
          ) : null}
          <span className="h-3 w-px bg-line" aria-hidden="true" />
          <span className="inline-flex items-center gap-1.5 text-ink-faint">
            <span className={cn("h-1.5 w-1.5 rounded-full", status.dot)} aria-hidden="true" />
            {status.label}
          </span>
        </div>
      </div>
    </header>
  );
}
