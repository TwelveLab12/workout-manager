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

/** Ce qu'un champ laisse taper : des chiffres, et pour un décimal une seule virgule ou un seul point. */
const TYPABLE = { integer: /^\d*$/, decimal: /^\d*[.,]?\d*$/ };

/**
 * Le texte qu'un champ accepte pour une frappe ou un collage : les espaces sont retirés, et ce qui ne
 * peut mener à aucun nombre (lettre, signe, seconde virgule, virgule dans un entier) est refusé :
 * `null`, le champ garde alors son texte (#161).
 */
export function typedText(next: string, integer?: boolean): string | null {
  const cleaned = next.replace(/\s+/g, "");
  return (integer ? TYPABLE.integer : TYPABLE.decimal).test(cleaned) ? cleaned : null;
}

/** Saisie en cours : vide, ou un séparateur seul (« , » avant « ,5 »). */
const isIncomplete = (text: string) => /^[.,]?$/.test(text.trim());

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
 * affichée. Seuls les chiffres (et un séparateur décimal) se tapent : une lettre ou un signe est
 * refusé, comme le ferait un champ `type="number"`, sans ses défauts (virgule selon la langue,
 * valeur illisible, molette). Au focus, la valeur est sélectionnée : la frappe la remplace. Un texte
 * vide ou hors limites reste affiché avec son message, relié au champ et annoncé ; la valeur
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
  // Une saisie en cours (champ vidé pour retaper) n'est signalée qu'à la sortie du champ ou à
  // l'envoi du formulaire : l'alerte couperait la parole avant la frappe du nouveau nombre.
  const [revealed, setRevealed] = useState(false);
  if (!Object.is(props.value, shown)) {
    setShown(props.value);
    const current = readNumber(text, rules);
    if (!("value" in current) || current.value !== props.value) {
      setText(numberText(props.value));
      setRevealed(false);
    }
  }
  const read = readNumber(text, rules);
  // `invalid` bloque un formulaire tout de suite ; `error` est le message affiché.
  const invalid = "error" in read;
  const error = "error" in read && (revealed || !isIncomplete(text)) ? read.error : "";
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  // L'aide d'un champ facultatif le décrit toujours, lue dès le focus ; elle ne s'affiche qu'une fois
  // le champ vide. Le message d'erreur ne le décrit que lorsqu'il est affiché.
  const describedBy = [emptyHint && hintId, error && errorId].filter(Boolean).join(" ");
  const selectOnRelease = useRef(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    onInvalidChange?.(id, invalid);
    return () => onInvalidChange?.(id, false);
  }, [id, invalid, onInvalidChange]);

  // Une frappe ou un collage refusé l'est avant d'entrer : la sélection posée au focus reste, et le
  // chiffre suivant la remplace. Refusé après coup, le texte serait réécrit par React, curseur en fin
  // (« 22,5 », « a », « 3 » donnerait « 22,53 »). `change` reste le filet d'une composition (IME), qui
  // ne s'annule pas.
  const integer = rules.integer;
  useEffect(() => {
    const field = input.current;
    if (!field) return;
    const refuse = (event: InputEvent) => {
      if (!event.inputType.startsWith("insert") || event.isComposing) return;
      const data = event.data ?? event.dataTransfer?.getData("text/plain") ?? "";
      const { value, selectionStart, selectionEnd } = field;
      const next =
        value.slice(0, selectionStart ?? value.length) +
        data +
        value.slice(selectionEnd ?? value.length);
      if (typedText(next, integer) === null) event.preventDefault();
    };
    field.addEventListener("beforeinput", refuse);
    return () => field.removeEventListener("beforeinput", refuse);
  }, [integer]);

  // Un envoi montre aussi l'erreur d'un champ resté vide qui a encore le focus (Entrée).
  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const reveal = () => setRevealed(true);
    form.addEventListener("submit", reveal);
    return () => form.removeEventListener("submit", reveal);
  }, []);

  function change(typed: string) {
    const next = typedText(typed, rules.integer);
    if (next === null) return;
    setText(next);
    // Un nombre tapé efface l'erreur ; un champ qu'on vide à nouveau (il disait un nombre) repart
    // sans erreur affichée jusqu'à sa sortie, même s'il avait déjà été quitté.
    if (!isIncomplete(text) || !isIncomplete(next)) setRevealed(false);
    const result = readNumber(next, rules);
    if (!("value" in result) || result.value === props.value) return;
    if (props.optional) props.onValue(result.value);
    else if (result.value !== undefined) props.onValue(result.value);
  }

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {label !== undefined && <Label htmlFor={id}>{label}</Label>}
      <Input
        ref={input}
        id={id}
        inputMode={rules.integer ? "numeric" : "decimal"}
        autoComplete="off"
        value={text}
        aria-label={name}
        aria-invalid={error !== ""}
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
          setRevealed(true);
        }}
        // Bordure d'erreur opaque en sombre aussi : la variante à 50 % du champ shadcn tombe sous 3:1
        // (WCAG 1.4.11).
        className={cn(
          "h-12 border-input text-base md:text-base dark:aria-invalid:border-destructive",
          inputClassName,
        )}
      />
      {emptyHint && (
        <p
          id={hintId}
          className={cn("text-sm text-muted-foreground", text.trim() !== "" && "sr-only")}
        >
          {emptyHint}
        </p>
      )}
      <p id={errorId} role="alert" className="text-sm font-semibold text-destructive empty:hidden">
        {error}
      </p>
    </div>
  );
}
