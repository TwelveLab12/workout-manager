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
  /** Ouvre le menu de l'app (historique, compte, sauvegarde), distinct des actions de la séance. */
  onMenu: () => void;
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
  onMenu,
}: SessionHeaderProps) {
  const elapsed = useElapsed(startedAt, endedAt);
  return (
    <header className="px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-3">
      <div className="mx-auto flex w-full max-w-md flex-col gap-3">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onMenu}
            data-focus="app-menu"
            aria-label="Menu de l'application"
            className="border-border bg-card hover:bg-secondary grid size-12 place-items-center rounded-[10px] border"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
        </div>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-heading text-2xl leading-none font-bold tracking-wide uppercase">
              {title}
            </h1>
            <p className="text-muted-foreground mt-1 text-sm tabular-nums">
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
      </div>
    </header>
  );
}
