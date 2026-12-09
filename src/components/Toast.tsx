"use client";

import { useEffect } from "react";
import type { Notice } from "@/hooks/usePlannerState";
import { cn } from "@/components/ui";
import { IconCheck, IconWarning, IconX } from "@/components/icons";

export function Toast({
  notice,
  onDismiss,
}: {
  notice: Notice | null;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(onDismiss, 4400);
    return () => window.clearTimeout(timer);
  }, [notice, onDismiss]);

  if (!notice) return null;

  return (
    <div
      className={cn(
        "fixed right-4 top-4 z-[60] flex max-w-sm items-start gap-2 border px-3 py-2 shadow-lifted",
        notice.tone === "error"
          ? "border-rust bg-rust-soft text-rust"
          : notice.tone === "success"
            ? "border-olive bg-olive-soft text-olive"
            : "border-ink bg-paper-light text-ink",
      )}
      role="status"
      aria-live="polite"
    >
      <span className="mt-0.5 shrink-0">
        {notice.tone === "error" ? (
          <IconWarning size={13} />
        ) : notice.tone === "success" ? (
          <IconCheck size={13} />
        ) : (
          <span className="block h-2 w-2 bg-gold" />
        )}
      </span>
      <p className="font-mono text-[10px] leading-relaxed tracking-[0.02em]">{notice.message}</p>
      <button
        type="button"
        onClick={onDismiss}
        className="ml-1 shrink-0 opacity-60 hover:opacity-100"
        aria-label="Dismiss notification"
      >
        <IconX size={12} />
      </button>
    </div>
  );
}
