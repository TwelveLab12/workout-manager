"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SheetClose, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { MAX_PULLEYS, stepCablePosition } from "@/domain/cable";
import { stepWeight } from "@/domain/weight-step";
import type { ExerciseRef, WorkoutSet } from "@/domain/workout";
import { formatNumber } from "@/lib/format";
import { Stepper } from "../stepper";
import { MoveButtons } from "./move-buttons";

export interface SetVariantValues {
  reps: number;
  weight: number;
  label?: string;
  cablePositions?: number[];
  /** Édition : enchaînée à la suivante. Ajout : la série précédente s'enchaîne à celle-ci. */
  chained: boolean;
}

interface SetVariantFormProps {
  /** `add` : nouvelle série (reps et poids se règlent ici) ; `edit` : variante d'une série existante. */
  mode: "add" | "edit";
  setNumber: number;
  /** Série modifiée, ou modèle de la nouvelle (la dernière de l'exercice). */
  set: WorkoutSet;
  exercise: ExerciseRef;
  /** Pas des boutons − / + du poids. */
  weightStep: number;
  /**
   * Édition : une dernière série ne s'enchaîne à rien (la pause entre exercices prend le relais).
   * Ajout : sans série précédente, il n'y a rien à enchaîner.
   */
  canChain: boolean;
  onSubmit: (values: SetVariantValues) => void;
  /** Édition : position de la série et déplacement d'un cran (alternative au glissement). */
  position?: { index: number; count: number; onMove: (direction: -1 | 1) => void };
}

/**
 * Ce qui change d'une série à l'autre au sein d'un exercice (ADR 0024) : libellé de la variante,
 * réglage de poulie et enchaînement sans pause. À l'ajout, on règle aussi reps et poids pour créer
 * la série différente d'un seul geste ; à l'édition, ils se règlent sur la ligne de la série.
 */
export function SetVariantForm({
  mode,
  setNumber,
  set,
  exercise,
  weightStep,
  canChain,
  onSubmit,
  position,
}: SetVariantFormProps) {
  const adding = mode === "add";
  const hasCable =
    exercise.equipment === "Poulie" || Boolean(exercise.cablePositions || set.cablePositions);
  const [reps, setReps] = useState(set.reps);
  const [weight, setWeight] = useState(set.weight);
  const [label, setLabel] = useState(adding ? "" : (set.label ?? ""));
  const [pulleys, setPulleys] = useState<(number | undefined)[]>(
    set.cablePositions ?? exercise.cablePositions ?? [undefined],
  );
  const [chained, setChained] = useState(!adding && set.restSec === 0);
  const [pulleyError, setPulleyError] = useState("");
  const labelInput = useRef<HTMLInputElement>(null);
  useEffect(() => labelInput.current?.focus(), []);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const someSet = pulleys.some((position) => position !== undefined);
    const allSet = pulleys.every((position) => position !== undefined);
    if (hasCable && someSet && !allSet) {
      setPulleyError("Règle chaque poulie, ou laisse le réglage vide.");
      return;
    }
    setPulleyError("");
    const positions = hasCable && allSet && someSet ? (pulleys as number[]) : undefined;
    // Un réglage identique à celui de l'exercice n'est pas recopié sur la série.
    const own =
      positions && JSON.stringify(positions) !== JSON.stringify(exercise.cablePositions)
        ? positions
        : undefined;
    onSubmit({
      reps,
      weight,
      label: label.trim() || undefined,
      cablePositions: own,
      chained: chained && canChain,
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <SheetHeader>
        <SheetTitle className="font-heading text-xl font-bold tracking-wide uppercase">
          {adding ? `Nouvelle série ${setNumber}` : `Modifier la série ${setNumber}`}
        </SheetTitle>
      </SheetHeader>
      <div className="flex flex-col gap-4 px-4">
        {adding && (
          <div className="grid grid-cols-2 gap-2">
            <Stepper
              label="Répétitions"
              value={String(reps)}
              onStep={(direction) => setReps((value) => Math.max(0, value + direction))}
            />
            <Stepper
              label={`Poids en ${set.unit}`}
              value={formatNumber(weight)}
              onStep={(direction) => setWeight((value) => stepWeight(value, direction, weightStep))}
            />
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="set-variant-label">
            Variante <span className="text-muted-foreground font-normal">(facultatif)</span>
          </Label>
          <Input
            id="set-variant-label"
            ref={labelInput}
            value={label}
            maxLength={60}
            autoComplete="off"
            placeholder="Haltères alternés"
            onChange={(event) => setLabel(event.target.value)}
            className="border-input h-12 text-base md:text-base"
          />
        </div>
        {hasCable && (
          <fieldset aria-describedby="set-pulley-error" className="flex flex-col gap-2">
            <legend className="mb-1.5 text-sm font-medium">
              Réglage de la poulie pour cette série{" "}
              <span className="text-muted-foreground font-normal">(facultatif)</span>
            </legend>
            {pulleys.map((position, index) => (
              <Stepper
                key={index}
                label={pulleys.length > 1 ? `Poulie ${index + 1}` : "Position de la poulie"}
                value={position === undefined ? "—" : String(position)}
                onStep={(direction) =>
                  setPulleys((current) =>
                    current.map((value, i) =>
                      i === index ? stepCablePosition(value, direction, exercise.cableMax) : value,
                    ),
                  )
                }
              />
            ))}
            <p
              id="set-pulley-error"
              role="alert"
              className="text-destructive text-sm font-semibold empty:hidden"
            >
              {pulleyError}
            </p>
            <label className="flex min-h-12 items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                checked={pulleys.length === MAX_PULLEYS}
                onChange={(event) =>
                  setPulleys((current) =>
                    event.target.checked ? [current[0], current[0]] : [current[0]],
                  )
                }
                className="accent-primary size-6 shrink-0"
              />
              Deux poulies réglées
            </label>
          </fieldset>
        )}
        {canChain && (
          <label className="flex min-h-12 items-center gap-3 text-sm font-medium">
            <input
              type="checkbox"
              checked={chained}
              onChange={(event) => setChained(event.target.checked)}
              className="accent-primary size-6 shrink-0"
            />
            <span className="flex flex-col">
              {adding
                ? "Enchaîner sans pause après la série précédente"
                : "Enchaîner sans pause avec la série suivante"}
              <span className="text-muted-foreground text-xs font-normal">
                Dropset : aucun chrono n&apos;est proposé entre les deux séries.
              </span>
            </span>
          </label>
        )}
        {position && !adding && <MoveButtons what="la série" {...position} />}
      </div>
      <SheetFooter className="grid grid-cols-2">
        <SheetClose render={<Button type="button" variant="outline" className="h-12 text-base" />}>
          Annuler
        </SheetClose>
        <Button
          type="submit"
          className="bg-primary text-primary-foreground h-12 text-base font-semibold"
        >
          {adding ? "Ajouter la série" : "Enregistrer"}
        </Button>
      </SheetFooter>
    </form>
  );
}
