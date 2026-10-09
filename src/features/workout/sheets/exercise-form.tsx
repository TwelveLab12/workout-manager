"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SheetClose, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { MAX_PULLEYS, stepCablePosition } from "@/domain/cable";
import { SET_REST_PRESETS } from "@/domain/set-rest";
import { WEIGHT_STEPS, weightStepOf } from "@/domain/weight-step";
import type { ExerciseRef, WeightUnit } from "@/domain/workout";
import { formatClock, formatNumber } from "@/lib/format";
import { Chip } from "../chip";
import { EQUIPMENT } from "../exercise-catalog";
import { Stepper } from "../stepper";
import { MoveButtons } from "./move-buttons";

interface ExerciseFormProps {
  title: string;
  submitLabel: string;
  initial: ExerciseRef;
  /** Unité des séries de l'exercice, qui détermine les pas de poids proposés. */
  unit?: WeightUnit;
  /** L'exercice charge 2 éléments (haltères, poulies) : poids noté par élément, total affiché. */
  doubled?: boolean;
  onSubmit: (exercise: ExerciseRef, options: { doubled: boolean }) => void;
  /** Renseigné à la modification : ajoute « Supprimer l'exercice » sous les boutons d'envoi. */
  onDelete?: () => void;
  /** Modification : position de l'exercice et déplacement d'un cran (alternative au glissement). */
  position?: { index: number; count: number; onMove: (direction: -1 | 1) => void };
}

/** Nom, équipement et description : sert à modifier un exercice et à en créer un nouveau. */
export function ExerciseForm({
  title,
  submitLabel,
  initial,
  unit = "kg",
  doubled: initialDoubled,
  onSubmit,
  onDelete,
  position,
}: ExerciseFormProps) {
  const [name, setName] = useState(initial.name);
  const [equipment, setEquipment] = useState(initial.equipment ?? "");
  const [description, setDescription] = useState(initial.description ?? "");
  const [weightStep, setWeightStep] = useState(weightStepOf(initial, unit));
  const [restSec, setRestSec] = useState(initial.restSec);
  const [unilateral, setUnilateral] = useState(initial.unilateral ?? false);
  const [doubled, setDoubled] = useState(initialDoubled ?? false);
  const [pulleys, setPulleys] = useState<(number | undefined)[]>(
    initial.cablePositions ?? [undefined],
  );
  const [cableMax, setCableMax] = useState(initial.cableMax ? String(initial.cableMax) : "");
  const [error, setError] = useState("");
  const [pulleyError, setPulleyError] = useState("");
  const pulleyFieldset = useRef<HTMLFieldSetElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameInput.current?.focus();
    nameInput.current?.select();
  }, []);

  // Un équipement déjà saisi hors liste reste proposé, pour ne pas le perdre à la modification.
  const options = [
    "",
    ...EQUIPMENT,
    ...(initial.equipment && !EQUIPMENT.some((e) => e === initial.equipment)
      ? [initial.equipment]
      : []),
  ];

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Donne un nom à l'exercice.");
      nameInput.current?.focus();
      return;
    }
    const isCable = equipment === "Poulie";
    const someSet = pulleys.some((position) => position !== undefined);
    const allSet = pulleys.every((position) => position !== undefined);
    if (isCable && someSet && !allSet) {
      setPulleyError("Règle chaque poulie, ou laisse le réglage vide.");
      // Le focus va sur le « + » de la première poulie sans cran.
      const empty = [...(pulleyFieldset.current?.querySelectorAll("output") ?? [])].find(
        (output) => output.textContent === "—",
      );
      empty?.parentElement?.querySelectorAll("button")[1]?.focus();
      return;
    }
    setPulleyError("");
    onSubmit(
      {
        name: trimmed,
        equipment: equipment || undefined,
        description: description.trim() || undefined,
        restSec,
        unilateral: unilateral || undefined,
        ...(isCable && allSet && someSet ? { cablePositions: pulleys as number[] } : {}),
        ...(isCable && Number(cableMax) > 0 ? { cableMax: Math.round(Number(cableMax)) } : {}),
        // Le pas par défaut n'est pas écrit : l'exercice garde ainsi le réglage global futur.
        weightStep: weightStep === weightStepOf({ name: "" }, unit) ? undefined : weightStep,
      },
      { doubled },
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <SheetHeader>
        <SheetTitle className="font-heading text-xl font-bold tracking-wide uppercase">
          {title}
        </SheetTitle>
      </SheetHeader>
      <div className="flex flex-col gap-4 px-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="exercise-name">
            Nom <span className="text-muted-foreground font-normal">(obligatoire)</span>
          </Label>
          <Input
            id="exercise-name"
            ref={nameInput}
            value={name}
            maxLength={60}
            autoComplete="off"
            aria-invalid={error ? true : undefined}
            aria-describedby="exercise-name-error"
            onChange={(event) => setName(event.target.value)}
            className="border-input h-12 text-base md:text-base"
          />
          <p
            id="exercise-name-error"
            role="alert"
            className="text-destructive text-sm font-semibold empty:hidden"
          >
            {error}
          </p>
        </div>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">
            Équipement <span className="text-muted-foreground font-normal">(facultatif)</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {options.map((option) => (
              <Chip
                key={option || "aucun"}
                name="equipment"
                value={option}
                checked={equipment === option}
                onChange={() => setEquipment(option)}
              >
                {option || "Aucun"}
              </Chip>
            ))}
          </div>
        </fieldset>
        <label className="flex min-h-12 items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            checked={doubled}
            onChange={(event) => setDoubled(event.target.checked)}
            className="accent-primary size-6 shrink-0"
          />
          <span>
            {equipment === "Haltère" ? "Deux haltères" : "2 éléments chargés"}
            <span className="text-muted-foreground block font-normal">
              {equipment === "Haltère"
                ? "Le poids est noté par haltère, le total s'affiche."
                : "Haltères, poulies : le poids est noté par élément, le total s'affiche."}
            </span>
          </span>
        </label>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Pas du poids ({unit})</legend>
          <div className="flex flex-wrap gap-2">
            {[...new Set([...WEIGHT_STEPS[unit], weightStepOf(initial, unit)])]
              .sort((a, b) => a - b)
              .map((step) => (
                <Chip
                  key={step}
                  name="weight-step"
                  value={String(step)}
                  checked={weightStep === step}
                  onChange={() => setWeightStep(step)}
                >
                  {formatNumber(step)}
                </Chip>
              ))}
          </div>
        </fieldset>
        {equipment === "Poulie" && (
          <fieldset
            ref={pulleyFieldset}
            aria-describedby="pulley-error"
            className="flex flex-col gap-2"
          >
            <legend className="mb-1.5 text-sm font-medium">
              Réglage de la poulie{" "}
              <span className="text-muted-foreground font-normal">(facultatif)</span>
            </legend>
            {pulleys.map((position, index) => {
              const label = pulleys.length > 1 ? `Poulie ${index + 1}` : "Position de la poulie";
              return (
                <Stepper
                  key={index}
                  label={label}
                  value={position === undefined ? "—" : String(position)}
                  onStep={(direction) =>
                    setPulleys((current) =>
                      current.map((value, i) =>
                        i === index
                          ? stepCablePosition(value, direction, Number(cableMax) || undefined)
                          : value,
                      ),
                    )
                  }
                />
              );
            })}
            <p
              id="pulley-error"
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
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cable-max">
                Nombre de crans de la machine{" "}
                <span className="text-muted-foreground font-normal">(facultatif)</span>
              </Label>
              <Input
                id="cable-max"
                type="number"
                inputMode="numeric"
                min={1}
                value={cableMax}
                onChange={(event) => setCableMax(event.target.value)}
                className="border-input h-12 text-base md:text-base"
              />
            </div>
          </fieldset>
        )}
        <label className="flex min-h-12 items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            checked={unilateral}
            onChange={(event) => setUnilateral(event.target.checked)}
            className="accent-primary size-6 shrink-0"
          />
          <span>
            Exercice unilatéral
            <span className="text-muted-foreground block font-normal">
              Chaque série se fait à gauche puis à droite : elle compte pour deux.
            </span>
          </span>
        </label>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Pause entre les séries</legend>
          <div className="flex flex-wrap gap-2">
            {[
              undefined,
              ...[
                ...new Set([...SET_REST_PRESETS, ...(initial.restSec ? [initial.restSec] : [])]),
              ].sort((a, b) => a - b),
            ].map((seconds) => (
              <Chip
                key={seconds ?? "aucune"}
                name="rest-sec"
                value={String(seconds ?? "")}
                checked={restSec === seconds}
                onChange={() => setRestSec(seconds)}
              >
                {seconds === undefined ? "Aucune" : formatClock(seconds)}
              </Chip>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="exercise-description">
            Description <span className="text-muted-foreground font-normal">(facultatif)</span>
          </Label>
          <Textarea
            id="exercise-description"
            value={description}
            rows={2}
            maxLength={120}
            onChange={(event) => setDescription(event.target.value)}
            className="border-input text-base md:text-base"
          />
        </div>
        {position && <MoveButtons what="l'exercice" {...position} />}
      </div>
      <SheetFooter className="grid grid-cols-2">
        <SheetClose render={<Button type="button" variant="outline" className="h-12 text-base" />}>
          Annuler
        </SheetClose>
        <Button
          type="submit"
          className="bg-primary text-primary-foreground h-12 text-base font-semibold"
        >
          {submitLabel}
        </Button>
      </SheetFooter>
      {onDelete && (
        <div className="border-border mx-4 mb-4 border-t pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={onDelete}
            className="border-destructive text-destructive h-12 w-full text-base font-semibold"
          >
            Supprimer l&apos;exercice
          </Button>
        </div>
      )}
    </form>
  );
}
