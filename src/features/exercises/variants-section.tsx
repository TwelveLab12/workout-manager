"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { stepCablePosition } from "@/domain/cable";
import type { ExerciseVariant } from "@/domain/exercise-library";
import { SET_REST_PRESETS } from "@/domain/set-rest";
import { formatClock } from "@/lib/format";
import { Chip } from "../workout/chip";
import { Stepper } from "../workout/stepper";

interface VariantsSectionProps {
  variants: ExerciseVariant[];
  /** L'exercice est à la poulie : chaque variante peut régler un cran. */
  cable: boolean;
  onChange: (next: ExerciseVariant[]) => void;
  /** Signale un champ numérique invalide (ou corrigé) : la fiche attend avant de s'enregistrer. Stable. */
  onInvalidChange?: (id: string, invalid: boolean) => void;
}

/** Nombre facultatif : vide = « comme l'exercice ». La valeur n'est transmise que si elle est valide. */
function OptionalNumberField({
  label,
  name,
  value,
  min,
  integer,
  onValue,
  onInvalidChange,
}: {
  /** Libellé visible, court. */
  label: string;
  /** Nom accessible complet (contient le libellé visible) : distingue les variantes entre elles. */
  name: string;
  value: number | undefined;
  min: number;
  integer?: boolean;
  onValue: (value: number | undefined) => void;
  onInvalidChange?: (id: string, invalid: boolean) => void;
}) {
  const id = useId();
  const [text, setText] = useState(value === undefined ? "" : String(value).replace(".", ","));
  const parsed = Number(text.replace(",", "."));
  const invalid = text.trim() !== "" && (!Number.isFinite(parsed) || parsed < min);
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  useEffect(() => {
    onInvalidChange?.(id, invalid);
    return () => onInvalidChange?.(id, false);
  }, [id, invalid, onInvalidChange]);
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        inputMode={integer ? "numeric" : "decimal"}
        value={text}
        placeholder="—"
        aria-label={name}
        aria-invalid={invalid}
        aria-describedby={`${hintId} ${errorId}`}
        onChange={(event) => {
          setText(event.target.value);
          const raw = event.target.value.trim();
          if (raw === "") return onValue(undefined);
          const next = Number(raw.replace(",", "."));
          if (Number.isFinite(next) && next >= min) onValue(integer ? Math.round(next) : next);
        }}
        className="border-input h-12 text-base md:text-base"
      />
      {/* Visible hors du champ : un texte d'aide dans le placeholder serait coupé à 320 px. */}
      <p id={hintId} className="text-muted-foreground text-sm empty:hidden">
        {text.trim() === "" ? "Vide : comme l'exercice" : ""}
      </p>
      <p id={errorId} role="alert" className="text-destructive text-sm font-semibold empty:hidden">
        {invalid
          ? integer
            ? `Saisis un nombre entier, ${min} ou plus.`
            : `Saisis un nombre, ${min} ou plus.`
          : ""}
      </p>
    </div>
  );
}

/** Les variantes d'un exercice : de quoi composer vite une séance (chaque position de poulie, chaque prise…). */
export function VariantsSection({
  variants,
  cable,
  onChange,
  onInvalidChange,
}: VariantsSectionProps) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const group = useId();

  function add(event: React.FormEvent) {
    event.preventDefault();
    const typed = name.trim();
    if (!typed) {
      setError("Donne un nom à la variante.");
      input.current?.focus();
      return;
    }
    if (variants.some((v) => v.name.localeCompare(typed, "fr", { sensitivity: "base" }) === 0)) {
      setError("Une variante porte déjà ce nom.");
      input.current?.focus();
      return;
    }
    setError("");
    setName("");
    onChange([...variants, { id: crypto.randomUUID(), name: typed }]);
    input.current?.focus();
  }

  const patch = (id: string, change: Partial<ExerciseVariant>) =>
    onChange(variants.map((v) => (v.id === id ? { ...v, ...change } : v)));
  const clear = (id: string, key: keyof ExerciseVariant) =>
    onChange(
      variants.map((v) => {
        if (v.id !== id) return v;
        const { [key]: _removed, ...rest } = v;
        return rest as ExerciseVariant;
      }),
    );

  return (
    <section aria-labelledby="variants-title" className="flex flex-col gap-3">
      <h3 id="variants-title" className="font-heading text-lg font-bold">
        Variantes
      </h3>
      <p className="text-muted-foreground text-sm">
        Chaque variante s&apos;ajoute à la séance comme une série de l&apos;exercice, avec son nom
        et ses réglages. Pratique quand une position ou une prise cible une zone différente.
      </p>
      {variants.length > 0 && (
        <ul className="flex flex-col gap-3">
          {variants.map((variant) => (
            <li key={variant.id}>
              <fieldset className="border-border bg-card flex flex-col gap-3 rounded-2xl border p-3.5">
                <legend className="px-1 text-sm font-semibold">Variante « {variant.name} »</legend>
                {cable && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium" aria-hidden="true">
                      Position de la poulie
                    </span>
                    <Stepper
                      label={`Position de la poulie, ${variant.name}`}
                      value={
                        variant.cablePosition === undefined ? "—" : String(variant.cablePosition)
                      }
                      onStep={(direction) => {
                        const next = stepCablePosition(variant.cablePosition, direction);
                        if (next === undefined) clear(variant.id, "cablePosition");
                        else patch(variant.id, { cablePosition: next });
                      }}
                    />
                  </div>
                )}
                <div className="grid grid-cols-2 items-start gap-3">
                  <OptionalNumberField
                    label="Répétitions"
                    name={`Répétitions, ${variant.name}`}
                    value={variant.reps}
                    min={1}
                    integer
                    onInvalidChange={onInvalidChange}
                    onValue={(reps) =>
                      reps === undefined ? clear(variant.id, "reps") : patch(variant.id, { reps })
                    }
                  />
                  <OptionalNumberField
                    label="Poids"
                    name={`Poids, ${variant.name}`}
                    value={variant.weight}
                    min={0}
                    onInvalidChange={onInvalidChange}
                    onValue={(weight) =>
                      weight === undefined
                        ? clear(variant.id, "weight")
                        : patch(variant.id, { weight })
                    }
                  />
                </div>
                <fieldset className="flex flex-col gap-1.5">
                  <legend className="mb-1.5 text-sm font-medium">Repos après la série</legend>
                  <div className="flex flex-wrap gap-2">
                    <Chip
                      name={`${group}-${variant.id}-rest`}
                      value="0"
                      checked={variant.restSec === undefined}
                      onChange={() => clear(variant.id, "restSec")}
                    >
                      Comme l&apos;exercice
                    </Chip>
                    {SET_REST_PRESETS.map((seconds) => (
                      <Chip
                        key={seconds}
                        name={`${group}-${variant.id}-rest`}
                        value={String(seconds)}
                        checked={variant.restSec === seconds}
                        onChange={() => patch(variant.id, { restSec: seconds })}
                      >
                        {formatClock(seconds)}
                      </Chip>
                    ))}
                  </div>
                </fieldset>
                <button
                  type="button"
                  onClick={() => {
                    onChange(variants.filter((v) => v.id !== variant.id));
                    input.current?.focus();
                  }}
                  aria-label={`Retirer la variante ${variant.name}`}
                  className="text-destructive border-border bg-card hover:bg-secondary inline-flex min-h-12 items-center justify-center rounded-xl border px-4 font-semibold"
                >
                  <span aria-hidden="true">Retirer</span>
                </button>
              </fieldset>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="variant-new">Ajouter une variante</Label>
        <div className="flex gap-2">
          <Input
            id="variant-new"
            ref={input}
            value={name}
            autoComplete="off"
            placeholder="Ex. Poulie haute"
            aria-invalid={error !== ""}
            aria-describedby="variant-error"
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              // Entrée ajoute la variante sans envoyer le formulaire de l'exercice.
              if (event.key === "Enter") {
                event.preventDefault();
                add(event);
              }
            }}
            className="border-input h-12 min-w-0 flex-1 text-base md:text-base"
          />
          <Button type="button" variant="outline" onClick={add} className="h-12 text-base">
            Ajouter
          </Button>
        </div>
        <p
          id="variant-error"
          role="alert"
          className="text-destructive text-sm font-semibold empty:hidden"
        >
          {error}
        </p>
      </div>
    </section>
  );
}
