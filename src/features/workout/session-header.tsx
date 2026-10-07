"use client";

import { useEffect, useState } from "react";
import { SyncStatusLine } from "@/features/account/sync-status-line";
import { formatElapsed, formatLongDate } from "@/lib/format";

interface SessionHeaderProps {
  title: string;
  date: string;
  startedAt: string;
  endedAt: string | null | undefined;
  doneSets: number;
  onFinish?: () => void;
}

function useElapsed(startedAt: string, endedAt: string | null | undefined): string {
  const [now, setNow] = useState(() => new Date().toISOString());
  useEffect(() => {
    if (endedAt) return;
    const timer = setInterval(() => setNow(new Date().toISOString()), 30_000);
    return () => clearInterval(timer);
  }, [endedAt]);
  return formatElapsed(startedAt, endedAt ?? now);
}

export function SessionHeader({
  title,
  date,
  startedAt,
  endedAt,
  doneSets,
  onFinish,
}: SessionHeaderProps) {
  const elapsed = useElapsed(startedAt, endedAt);
  return (
    <header className="bg-background sticky top-0 z-10 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
      <div className="mx-auto flex w-full max-w-md items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-2xl leading-none font-bold tracking-wide uppercase">
            {title}
          </h1>
          <p className="text-muted-foreground mt-0.5 text-sm tabular-nums">
            <time dateTime={date}>{formatLongDate(date)}</time> · {elapsed} · {doneSets} série
            {doneSets > 1 ? "s" : ""} validée
            {doneSets > 1 ? "s" : ""}
          </p>
          <div className="empty:hidden">
            <SyncStatusLine />
          </div>
        </div>
        {onFinish && (
          <button
            type="button"
            onClick={onFinish}
            className="bg-foreground text-background h-12 shrink-0 rounded-[10px] px-4 font-semibold"
          >
            Terminer
          </button>
        )}
      </div>
    </header>
  );
}
