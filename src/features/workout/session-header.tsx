"use client";

import Link from "next/link";
import { SyncStatusLine } from "@/features/account/sync-status-line";
import { formatLongDate } from "@/lib/format";

interface SessionHeaderProps {
  title: string;
  date: string;
  doneSets: number;
  onFinish?: () => void;
  /** Ouvre l'édition du libellé et de la date. */
  onEdit: () => void;
  /** Ouvre le menu de l'app (historique, compte, sauvegarde), distinct des actions de la séance. */
  onMenu: () => void;
  /** Modèle de séance : lien de retour à la liste et résumé à la place de date et validations. */
  template?: { exercises: number; sets: number };
}

export function SessionHeader({
  title,
  date,
  doneSets,
  onFinish,
  onEdit,
  onMenu,
  template,
}: SessionHeaderProps) {
  return (
    <header className="px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-3">
      <div className="mx-auto flex w-full max-w-md flex-col gap-3">
        <div className="flex items-center justify-end gap-3">
          {/* Statut de synchro (et, sur un modèle, retour à la liste) à gauche du bouton de menu :
              même ligne, dans l'ordre du DOM. Rien d'affiché, ni ligne vide, sans statut. */}
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
            {template && (
              <Link
                href="/modeles"
                className="border-border bg-card hover:bg-secondary inline-flex h-12 items-center rounded-xl border px-4 font-semibold"
              >
                Modèles
              </Link>
            )}
            <div className="min-w-0 empty:hidden">
              <SyncStatusLine />
            </div>
          </div>
          <button
            type="button"
            onClick={onMenu}
            data-focus="app-menu"
            aria-label="Menu de l'application"
            className="border-border bg-card hover:bg-secondary grid size-12 shrink-0 place-items-center rounded-[10px] border"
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
            <div className="flex items-center gap-1">
              <h1 className="font-heading min-w-0 text-2xl leading-none font-bold tracking-wide [overflow-wrap:anywhere] uppercase">
                {title}
              </h1>
              <button
                type="button"
                onClick={onEdit}
                data-focus="edit-session"
                aria-label={template ? "Renommer le modèle" : "Modifier le libellé et la date"}
                className="hover:bg-secondary grid size-11 shrink-0 place-items-center rounded-[10px]"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
              </button>
            </div>
            <p className="text-muted-foreground mt-1 text-sm tabular-nums">
              {template ? (
                <>
                  Modèle · {template.exercises} exercice{template.exercises > 1 ? "s" : ""} ·{" "}
                  {template.sets} série{template.sets > 1 ? "s" : ""}
                </>
              ) : (
                <>
                  <time dateTime={date}>{formatLongDate(date)}</time> · {doneSets} série
                  {doneSets > 1 ? "s" : ""} validée
                  {doneSets > 1 ? "s" : ""}
                </>
              )}
            </p>
          </div>
          {onFinish && (
            <button
              type="button"
              onClick={onFinish}
              data-focus="finish"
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
