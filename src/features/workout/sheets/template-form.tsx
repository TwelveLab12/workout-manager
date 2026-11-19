"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NAV_ITEMS } from "@/features/navigation/nav-items";
import { TEMPLATE_NAME_MAX_LENGTH } from "@/features/templates/template-name";
import { SheetClose, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StickyFooter } from "./sticky-footer";

interface TemplateFormProps {
  /** Nom proposé : le libellé de la séance, sinon celui d'une routine neuve (« Routine N »). */
  defaultName: string;
  /** Après l'enregistrement : le nom du modèle créé, `null` avant. */
  savedName: string | null;
  /** Échec de l'écriture sur l'appareil. */
  failed: boolean;
  /**
   * Variante d'une routine (ADR 0047) : son nom affiché. La feuille s'intitule alors « Enregistrer
   * comme variante » et dit que la routine d'origine reste inchangée.
   */
  variantOf?: string;
  onSubmit: (name: string) => void;
}

/**
 * Enregistre la structure de la séance comme modèle (ADR 0027), ou comme variante de sa routine
 * d'origine (ADR 0047). Le résultat reste dans la feuille, annoncé et avec le lien vers la liste :
 * le focus ne se perd pas sur un bouton qui disparaît.
 */
export function TemplateForm({
  defaultName,
  savedName,
  failed,
  variantOf,
  onSubmit,
}: TemplateFormProps) {
  const [name, setName] = useState(defaultName);
  const nameInput = useRef<HTMLInputElement>(null);
  const result = useRef<HTMLParagraphElement>(null);
  // Le nom proposé est sélectionné : le taper le remplace, Entrée le garde.
  useEffect(() => {
    nameInput.current?.focus();
    nameInput.current?.select();
  }, []);
  useEffect(() => {
    if (savedName !== null) result.current?.focus();
  }, [savedName]);

  if (savedName !== null) {
    return (
      <div className="flex flex-col gap-4">
        <SheetHeader>
          <SheetTitle className="font-heading text-xl font-bold tracking-wide uppercase">
            Routine enregistrée
          </SheetTitle>
        </SheetHeader>
        <div className="flex flex-col gap-3 px-4">
          <p ref={result} tabIndex={-1} role="status" className="font-semibold outline-none">
            {savedName
              ? `La routine « ${savedName} » est enregistrée.`
              : "La routine est enregistrée."}
          </p>
          <Link
            href={NAV_ITEMS.templates.href}
            className="inline-flex h-12 items-center justify-center rounded-xl bg-primary font-semibold text-primary-foreground"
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
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(name);
      }}
      className="flex flex-col gap-4"
    >
      <SheetHeader>
        <SheetTitle className="font-heading text-xl font-bold tracking-wide uppercase">
          {variantOf === undefined ? "Enregistrer comme routine" : "Enregistrer comme variante"}
        </SheetTitle>
      </SheetHeader>
      <div className="flex flex-col gap-3 px-4">
        {/* Description du dialogue : annoncée à l'ouverture, alors que le focus va au champ. */}
        <SheetDescription>
          {variantOf !== undefined && (
            <>Une nouvelle routine sera créée : « {variantOf} » reste inchangée. </>
          )}
          Seuls les exercices, leur ordre, les séries, les charges et les réglages sont gardés : les
          séries validées et les notes ne le sont pas.
        </SheetDescription>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="template-name">
            Nom de la routine{" "}
            <span className="font-normal text-muted-foreground">(facultatif)</span>
          </Label>
          <Input
            id="template-name"
            ref={nameInput}
            value={name}
            maxLength={TEMPLATE_NAME_MAX_LENGTH}
            autoComplete="off"
            placeholder="Ex. Haut du corps A"
            aria-describedby={failed ? "template-error" : undefined}
            aria-invalid={failed ? true : undefined}
            onChange={(event) => setName(event.target.value)}
            className="h-12 border-input text-base md:text-base"
          />
        </div>
        <p
          id="template-error"
          role="alert"
          className="text-sm font-semibold text-destructive empty:hidden"
        >
          {failed ? "La routine n'a pas pu être enregistrée sur cet appareil." : ""}
        </p>
      </div>
      <StickyFooter className="grid grid-cols-2">
        <SheetClose render={<Button type="button" variant="outline" className="h-12 text-base" />}>
          Annuler
        </SheetClose>
        <Button
          type="submit"
          className="h-12 bg-primary text-base font-semibold text-primary-foreground"
        >
          Enregistrer
        </Button>
      </StickyFooter>
    </form>
  );
}
