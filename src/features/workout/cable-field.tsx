"use client";

import { useId, useState } from "react";
import { NumberField } from "@/components/number-field";
import { Label } from "@/components/ui/label";
import { stepCablePosition } from "@/domain/cable";

interface CableFieldProps {
  /** Libellé visible, au-dessus du champ et de ses boutons : il nomme le champ. */
  label: React.ReactNode;
  /** Début du nom des boutons : « Position de la poulie » donne « Position de la poulie : plus ». */
  buttonName: string;
  /**
   * Nom du champ quand le libellé ne suffit pas à le distinguer (« Position de la poulie, Poulie
   * haute ») ; il commence par le texte visible (WCAG 2.5.3).
   */
  name?: string;
  value: number | undefined;
  /** Ce que vaut le champ vide à cet endroit : « pas de réglage », « comme l'exercice ». */
  emptyHint: string;
  onValue: (value: number | undefined) => void;
  /** Signale un texte invalide (ou corrigé) : le formulaire attend qu'il le soit. Stable. */
  onInvalidChange?: (id: string, invalid: boolean) => void;
}

/**
 * Cran de la poulie (ADR 0017) : − / + avancent d'un cran à la fois, comme sur la machine, et la
 * valeur se saisit aussi au clavier. Vide = pas de réglage (− ne descend pas sous 1).
 */
export function CableField({
  label,
  buttonName,
  name,
  value,
  emptyHint,
  onValue,
  onInvalidChange,
}: CableFieldProps) {
  const id = useId();
  const labelId = `${id}-label`;
  /** Valeur dite après − / + : le bouton garde le focus, le champ changé n'est pas relu. */
  const [announcement, setAnnouncement] = useState("");
  function step(direction: -1 | 1) {
    const next = stepCablePosition(value, direction);
    onValue(next);
    setAnnouncement(next === undefined ? "Pas de réglage" : String(next));
  }
  const button =
    "text-muted-foreground hover:bg-secondary active:bg-border grid h-12 w-11 shrink-0 place-items-center rounded-[10px] text-xl";
  return (
    <div
      role="group"
      // Le nom distinctif, s'il y en a un : plusieurs variantes ont chacune leur groupe.
      aria-label={name}
      aria-labelledby={name ? undefined : labelId}
      className="flex flex-col gap-1.5"
    >
      <Label id={labelId} htmlFor={id}>
        {label}
      </Label>
      <div className="flex items-start gap-1">
        <button
          type="button"
          aria-label={`${buttonName} : moins`}
          onClick={() => step(-1)}
          className={button}
        >
          <span aria-hidden="true">−</span>
        </button>
        <NumberField
          id={id}
          name={name}
          optional
          min={1}
          integer
          value={value}
          emptyHint={emptyHint}
          onValue={onValue}
          onInvalidChange={onInvalidChange}
          className="flex-1"
          inputClassName="text-center text-xl font-semibold tabular-nums md:text-xl"
        />
        <span role="status" className="sr-only">
          {announcement}
        </span>
        <button
          type="button"
          aria-label={`${buttonName} : plus`}
          onClick={() => step(1)}
          className={button}
        >
          <span aria-hidden="true">+</span>
        </button>
      </div>
    </div>
  );
}
