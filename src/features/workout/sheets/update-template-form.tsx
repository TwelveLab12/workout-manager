"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { NAV_ITEMS } from "@/features/navigation/nav-items";
import { SheetClose, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StickyFooter } from "./sticky-footer";

interface UpdateTemplateFormProps {
  /** Nom affiché de la routine d'origine. */
  name: string;
  /** Résumé de la routine telle qu'elle est (« 3 exercices · 10 séries »). */
  before: string;
  /** Résumé de la séance, qui la remplacera. */
  after: string;
  /** Après la mise à jour : `true`, `false` avant. */
  updated: boolean;
  /**
   * Échec : écriture refusée par l'appareil (`write`, un nouvel essai peut passer), ou routine
   * supprimée depuis l'ouverture (`missing`, réessayer ne servirait à rien).
   */
  failure: UpdateTemplateFailure | null;
  onConfirm: () => void;
}

export type UpdateTemplateFailure = "write" | "missing";

/**
 * Confirme la mise à jour de la routine d'origine depuis la séance (ADR 0047). Rien n'en garde
 * l'ancienne version : la feuille dit ce qui sera remplacé, avec un résumé avant/après, et le
 * premier bouton atteint est « Annuler ». Le résultat reste dans la feuille, annoncé, comme
 * « Enregistrer comme routine ».
 */
export function UpdateTemplateForm({
  name,
  before,
  after,
  updated,
  failure,
  onConfirm,
}: UpdateTemplateFormProps) {
  const failed = failure !== null;
  const result = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (updated) result.current?.focus();
  }, [updated]);

  if (updated) {
    return (
      <div className="flex flex-col gap-4">
        <SheetHeader>
          <SheetTitle className="font-heading text-xl font-bold tracking-wide uppercase">
            Routine mise à jour
          </SheetTitle>
        </SheetHeader>
        <div className="flex flex-col gap-3 px-4">
          <p ref={result} tabIndex={-1} role="status" className="font-semibold outline-none">
            La routine « {name} » est mise à jour.
          </p>
          <Link
            href={NAV_ITEMS.templates.href}
            className="bg-primary text-primary-foreground inline-flex h-12 items-center justify-center rounded-xl font-semibold"
          >
            Voir les routines
          </Link>
        </div>
        <StickyFooter>
          <SheetClose render={<Button variant="outline" className="h-12 text-base" />}>
            Fermer
          </SheetClose>
        </StickyFooter>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <SheetHeader>
        <SheetTitle className="font-heading text-xl font-bold tracking-wide uppercase">
          Mettre à jour la routine
        </SheetTitle>
        <SheetDescription className="text-foreground text-base">
          Les exercices, leur ordre, les séries, les charges et les réglages de « {name} » seront
          remplacés par ceux de cette séance. Son nom ne changera pas.
        </SheetDescription>
      </SheetHeader>
      <div className="flex flex-col gap-3 px-4">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Routine actuelle</dt>
          <dd className="font-semibold tabular-nums">{before}</dd>
          <dt className="text-muted-foreground">Cette séance</dt>
          <dd className="font-semibold tabular-nums">{after}</dd>
        </dl>
        <p
          id="update-template-error"
          role="alert"
          className="text-destructive text-sm font-semibold empty:hidden"
        >
          {failure === "write" && "La routine n'a pas pu être mise à jour sur cet appareil."}
          {failure === "missing" &&
            `La routine « ${name} » n'existe plus sur cet appareil. Annulez, puis enregistrez la séance comme routine.`}
        </p>
      </div>
      <StickyFooter className="grid grid-cols-2">
        <SheetClose render={<Button type="button" variant="outline" className="h-12 text-base" />}>
          Annuler
        </SheetClose>
        <Button
          type="button"
          onClick={onConfirm}
          aria-describedby={failed ? "update-template-error" : undefined}
          className="bg-primary text-primary-foreground h-12 text-base font-semibold"
        >
          Mettre à jour
        </Button>
      </StickyFooter>
    </div>
  );
}
