"use client";

import Link from "next/link";
import { ArrowLeft, Pencil } from "lucide-react";
import { SyncStatusLine } from "@/features/account/sync-status-line";
import type { MenuAction } from "@/features/navigation/app-menu";
import { PageHeader } from "@/features/navigation/page-header";
import { formatLongDate } from "@/lib/format";

interface SessionHeaderProps {
  title: string;
  date: string;
  doneSets: number;
  onFinish?: () => void;
  /** Ouvre l'édition du libellé et de la date. */
  onEdit: () => void;
  /** Actions de la séance, au-dessus de la navigation dans le menu de l'application. */
  menuActions?: readonly MenuAction[];
  /** Modèle de séance : résumé à la place de date et validations. */
  template?: { exercises: number; sets: number };
  /** Séance qui n'est pas celle du jour (modèle, séance passée) : retour à sa liste. */
  back?: { href: string; label: string };
  /** Mode « Réorganiser » : seul le titre reste, ni menu, ni renommage, ni « Terminer », ni retour. */
  reordering?: boolean;
}

export function SessionHeader({
  title,
  date,
  doneSets,
  onFinish,
  onEdit,
  menuActions,
  template,
  back,
  reordering,
}: SessionHeaderProps) {
  if (reordering) {
    return (
      <PageHeader title="Réorganiser" bare>
        <p className="text-muted-foreground text-sm">{title}</p>
      </PageHeader>
    );
  }
  return (
    <PageHeader
      title={title}
      menuActions={menuActions}
      // Une séance passée ou un modèle n'est pas la destination « Séance du jour » du menu.
      current={back ? null : undefined}
      titleAddon={
        <button
          type="button"
          onClick={onEdit}
          data-focus="edit-session"
          aria-label={template ? "Renommer la routine" : "Modifier le libellé et la date"}
          className="hover:bg-secondary grid size-11 shrink-0 place-items-center rounded-[10px]"
        >
          <Pencil size={18} strokeWidth={2} aria-hidden="true" />
        </button>
      }
    >
      {/* Le conteneur ne s'affiche que s'il porte un lien : `SyncStatusLine` rend toujours un lien ou
          rien (un statut sans lien serait masqué ici). Retour et statut de synchro sous le titre, dans l'ordre du DOM. Rien d'affiché, ni ligne
          vide, quand ni l'un ni l'autre n'existe. */}
      <div className="hidden flex-wrap items-center gap-x-3 gap-y-1 has-[a]:flex">
        {back && (
          <Link
            href={back.href}
            className="text-primary inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline underline-offset-2"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span className="sr-only">Retour à</span> {back.label}
          </Link>
        )}
        <div className="min-w-0 empty:hidden">
          <SyncStatusLine />
        </div>
      </div>
      <div className="flex items-end justify-between gap-3">
        <p className="text-muted-foreground min-w-0 text-sm tabular-nums">
          {template ? (
            <>
              Routine · {template.exercises} exercice{template.exercises > 1 ? "s" : ""} ·{" "}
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
    </PageHeader>
  );
}
