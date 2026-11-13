"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "cn";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Texte d'une valeur dans le champ : virgule décimale, sans séparateur de milliers (relisible). */
export function numberText(value: number | undefined): string {
  return value === undefined ? "" : String(value).replace(".", ",");
}

export interface NumberRules {
  /** Plus petite valeur acceptée. */
  min: number;
  /** Nombre entier seulement (répétitions, cran de poulie). */
  integer?: boolean;
  /** Vide accepté : la valeur devient `undefined` (« comme l'exercice », « pas de réglage »). */
  optional?: boolean;
}

/**
 * Lit une saisie : chiffres, virgule ou point décimal (« 22,5 », « 22.5 », « 22, » en cours de
 * frappe). Rend la valeur, ou le message à afficher : rien n'est arrondi ni corrigé en silence.
 */
export function readNumber(
  text: string,
  { min, integer, optional }: NumberRules,
): { value: number | undefined } | { error: string } {
  const raw = text.trim();
  if (raw === "" && optional) return { value: undefined };
  const error = integer
    ? `Saisis un nombre entier, ${min} ou plus.`
    : `Saisis un nombre, ${min} ou plus.`;
  if (!/^(\d+([.,]\d*)?|[.,]\d+)$/.test(raw)) return { error };
  const value = Number(raw.replace(",", "."));
  if ((integer && !Number.isInteger(value)) || value < min) return { error };
  return { value };
}

interface CommonProps extends NumberRules {
  /** Identifiant du champ, pour un libellé placé ailleurs (`<label htmlFor>`) ; généré sinon. */
  id?: string;
  /** Libellé visible au-dessus du champ ; absent quand un en-tête de colonne le porte déjà. */
  label?: React.ReactNode;
  /**
   * Nom accessible, quand le libellé visible ne suffit pas à distinguer le champ (« Reps, série 2
   * de Squat »). Il commence par le texte visible (WCAG 2.5.3).
   */
  name?: string;
  /** Aide affichée sous le champ quand il est vide (champ facultatif). */
  emptyHint?: string;
  /** Signale un texte invalide (ou corrigé) : un formulaire attend qu'il le soit. Stable. */
  onInvalidChange?: (id: string, invalid: boolean) => void;
  className?: string;
  inputClassName?: string;
}

type NumberFieldProps = CommonProps &
  (
    | { optional?: false; value: number; onValue: (value: number) => void }
    | { optional: true; value: number | undefined; onValue: (value: number | undefined) => void }
  );

/**
 * Le champ numérique de l'application : répétitions, poids, cran de poulie, réglages par défaut.
 * Clavier adapté (`numeric` pour un entier, `decimal` sinon), virgule ou point acceptés, virgule
 * affichée. Au focus, la valeur est sélectionnée : la frappe la remplace sans l'effacer d'abord.
 * Un texte vide ou invalide reste affiché avec son message, relié au champ et annoncé ; la valeur
 * transmise reste la dernière valide (RGAA 11.10, 11.11 ; WCAG 3.3.1).
 */
export function NumberField(props: NumberFieldProps) {
  const {
    id: givenId,
    label,
    name,
    emptyHint,
    onInvalidChange,
    className,
    inputClassName,
    ...rules
  } = props;
  const generatedId = useId();
  const id = givenId ?? generatedId;
  const [text, setText] = useState(() => numberText(props.value));
  // Une valeur changée ailleurs (annulation, mode plein écran) remplace le texte, sauf s'il la dit
  // déjà (« 22, » pendant la frappe de « 22,5 »).
  const [shown, setShown] = useState(props.value);
  if (!Object.is(props.value, shown)) {
    setShown(props.value);
    const current = readNumber(text, rules);
    if (!("value" in current) || current.value !== props.value) setText(numberText(props.value));
  }
  const read = readNumber(text, rules);
  const error = "error" in read ? read.error : "";
  const invalid = error !== "";
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  // L'aide d'un champ facultatif le décrit toujours, lue dès le focus ; elle ne s'affiche qu'une fois
  // le champ vide. Le message d'erreur ne le décrit que lorsqu'il est affiché.
  const describedBy = [emptyHint && hintId, invalid && errorId].filter(Boolean).join(" ");
  const selectOnRelease = useRef(false);

  useEffect(() => {
    onInvalidChange?.(id, invalid);
    return () => onInvalidChange?.(id, false);
  }, [id, invalid, onInvalidChange]);

  function change(next: string) {
    setText(next);
    const result = readNumber(next, rules);
    if (!("value" in result) || result.value === props.value) return;
    if (props.optional) props.onValue(result.value);
    else if (result.value !== undefined) props.onValue(result.value);
  }

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {label !== undefined && <Label htmlFor={id}>{label}</Label>}
      <Input
        id={id}
        inputMode={rules.integer ? "numeric" : "decimal"}
        autoComplete="off"
        value={text}
        aria-label={name}
        aria-invalid={invalid}
        aria-required={rules.optional ? undefined : true}
        aria-describedby={describedBy || undefined}
        onChange={(event) => change(event.target.value)}
        onFocus={(event) => {
          event.currentTarget.select();
          selectOnRelease.current = true;
        }}
        // Le relâchement du clic (ou du doigt) qui donne le focus replacerait le curseur et
        // perdrait la sélection : il est ignoré une fois.
        onMouseUp={(event) => {
          if (!selectOnRelease.current) return;
          selectOnRelease.current = false;
          event.preventDefault();
        }}
        onBlur={() => {
          selectOnRelease.current = false;
        }}
        // Bordure d'erreur opaque en sombre aussi : la variante à 50 % du champ shadcn tombe sous 3:1
        // (WCAG 1.4.11).
        className={cn(
          "border-input dark:aria-invalid:border-destructive h-12 text-base md:text-base",
          inputClassName,
        )}
      />
      {emptyHint && (
        <p
          id={hintId}
          className={cn("text-muted-foreground text-sm", text.trim() !== "" && "sr-only")}
        >
          {emptyHint}
        </p>
      )}
      <p id={errorId} role="alert" className="text-destructive text-sm font-semibold empty:hidden">
        {error}
      </p>
    </div>
  );
}
