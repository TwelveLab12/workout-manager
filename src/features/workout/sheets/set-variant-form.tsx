"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NumberField } from "@/components/number-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SheetClose, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StickyFooter } from "./sticky-footer";
import type { ExerciseRef, WorkoutSet } from "@/domain/workout";
import { CableField } from "../cable-field";
import { REPS_LABEL, weightLabel } from "../set-row";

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
  /**
   * Édition : une dernière série ne s'enchaîne à rien (la pause entre exercices prend le relais).
   * Ajout : sans série précédente, il n'y a rien à enchaîner.
   */
  canChain: boolean;
  onSubmit: (values: SetVariantValues) => void;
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
  canChain,
  onSubmit,
}: SetVariantFormProps) {
  const adding = mode === "add";
  const hasCable =
    exercise.equipment === "Poulie" || Boolean(exercise.cablePositions || set.cablePositions);
  const [reps, setReps] = useState(set.reps);
  const [weight, setWeight] = useState(set.weight);
  const [label, setLabel] = useState(adding ? "" : (set.label ?? ""));
  const [cablePosition, setCablePosition] = useState<number | undefined>(
    (set.cablePositions ?? exercise.cablePositions)?.[0],
  );
  const [chained, setChained] = useState(!adding && set.restSec === 0);
  const labelInput = useRef<HTMLInputElement>(null);
  useEffect(() => labelInput.current?.focus(), []);
  /** Champs dont le texte est invalide : l'envoi attend qu'ils soient corrigés. */
  const invalid = useRef(new Set<string>());
  const onInvalidChange = useCallback((id: string, isInvalid: boolean) => {
    if (isInvalid) invalid.current.add(id);
    else invalid.current.delete(id);
  }, []);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (invalid.current.size > 0) {
      // Le message est déjà affiché sous le champ : on y ramène le focus.
      const [first] = invalid.current;
      if (first) document.getElementById(first)?.focus();
      return;
    }
    const positions = hasCable && cablePosition !== undefined ? [cablePosition] : undefined;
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
          <div className="grid grid-cols-2 items-start gap-3">
            <NumberField
              label={REPS_LABEL}
              min={0}
              integer
              value={reps}
              onValue={setReps}
              onInvalidChange={onInvalidChange}
            />
            <NumberField
              label={weightLabel(set.unit)}
              min={0}
              value={weight}
              onValue={setWeight}
              onInvalidChange={onInvalidChange}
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
          <CableField
            label={
              <>
                Position de la poulie pour cette série{" "}
                <span className="text-muted-foreground font-normal">(facultatif)</span>
              </>
            }
            buttonName="Position de la poulie"
            value={cablePosition}
            // Une série sans réglage propre reprend celui de l'exercice (ADR 0024).
            emptyHint={
              exercise.cablePositions ? "Vide : comme l'exercice" : "Vide : pas de réglage"
            }
            onValue={setCablePosition}
            onInvalidChange={onInvalidChange}
          />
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
      </div>
      <StickyFooter className="grid grid-cols-2">
        <SheetClose render={<Button type="button" variant="outline" className="h-12 text-base" />}>
          Annuler
        </SheetClose>
        <Button
          type="submit"
          className="bg-primary text-primary-foreground h-12 text-base font-semibold"
        >
          {adding ? "Ajouter la série" : "Enregistrer"}
        </Button>
      </StickyFooter>
    </form>
  );
}
