"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SheetClose, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { MAX_PULLEYS, stepCablePosition } from "@/domain/cable";
import type { ExerciseRef, WorkoutSet } from "@/domain/workout";
import { Stepper } from "../stepper";

export type SetVariantPatch = Pick<WorkoutSet, "label" | "cablePositions" | "restSec">;

interface SetVariantFormProps {
  setNumber: number;
  set: WorkoutSet;
  exercise: ExerciseRef;
  /** Une dernière série ne s'enchaîne à rien : la pause entre exercices prend le relais. */
  isLast: boolean;
  onSubmit: (patch: SetVariantPatch) => void;
}

/**
 * Ce qui change d'une série à l'autre au sein d'un exercice (ADR 0024) : libellé de la variante,
 * réglage de poulie et enchaînement sans pause. Le poids, les répétitions et la durée de la pause
 * se règlent ailleurs (ligne de la série, « Pause après cette série »).
 */
export function SetVariantForm({
  setNumber,
  set,
  exercise,
  isLast,
  onSubmit,
}: SetVariantFormProps) {
  const hasCable =
    exercise.equipment === "Poulie" || Boolean(exercise.cablePositions || set.cablePositions);
  const [label, setLabel] = useState(set.label ?? "");
  const [pulleys, setPulleys] = useState<(number | undefined)[]>(
    set.cablePositions ?? exercise.cablePositions ?? [undefined],
  );
  const [chained, setChained] = useState(set.restSec === 0);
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
      label: label.trim() || undefined,
      cablePositions: own,
      restSec: chained && !isLast ? 0 : set.restSec ? set.restSec : undefined,
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <SheetHeader>
        <SheetTitle className="font-heading text-xl font-bold tracking-wide uppercase">
          Variante de la série {setNumber}
        </SheetTitle>
      </SheetHeader>
      <div className="flex flex-col gap-4 px-4">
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
        {!isLast && (
          <label className="flex min-h-12 items-center gap-3 text-sm font-medium">
            <input
              type="checkbox"
              checked={chained}
              onChange={(event) => setChained(event.target.checked)}
              className="accent-primary size-6 shrink-0"
            />
            <span className="flex flex-col">
              Enchaîner sans pause avec la série suivante
              <span className="text-muted-foreground text-xs font-normal">
                Dropset : aucun chrono n&apos;est proposé après cette série.
              </span>
            </span>
          </label>
        )}
      </div>
      <SheetFooter className="grid grid-cols-2">
        <SheetClose render={<Button type="button" variant="outline" className="h-12 text-base" />}>
          Annuler
        </SheetClose>
        <Button
          type="submit"
          className="bg-primary text-primary-foreground h-12 text-base font-semibold"
        >
          Enregistrer
        </Button>
      </SheetFooter>
    </form>
  );
}
