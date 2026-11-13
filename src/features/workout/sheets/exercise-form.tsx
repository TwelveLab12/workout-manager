"use client";

import { ChevronDown } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SheetClose, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StickyFooter } from "./sticky-footer";
import { Textarea } from "@/components/ui/textarea";
import { DEFAULT_EQUIPMENT, equipmentOptionsFor } from "@/domain/equipment";
import { SET_REST_PRESETS } from "@/domain/set-rest";
import { WEIGHT_STEPS, weightStepOf } from "@/domain/weight-step";
import type { ExerciseRef, WeightUnit } from "@/domain/workout";
import { formatClock, formatNumber } from "@/lib/format";
import { CableField } from "../cable-field";
import { Chip } from "../chip";

interface ExerciseFormProps {
  title: string;
  submitLabel: string;
  initial: ExerciseRef;
  /** Unité des séries de l'exercice, qui détermine les pas de poids proposés. */
  unit?: WeightUnit;
  /** Matériel de l'utilisateur, à proposer (ADR 0033) ; absent = tout le matériel d'origine. */
  equipment?: readonly string[];
  /** L'exercice charge 2 éléments (haltères, poulies) : poids noté par élément, total affiché. */
  doubled?: boolean;
  onSubmit: (exercise: ExerciseRef, options: { doubled: boolean }) => void;
  /** Renseigné à la modification : ajoute « Supprimer l'exercice » sous les boutons d'envoi. */
  onDelete?: () => void;
}

/** Nom, équipement et description : sert à modifier un exercice et à en créer un nouveau. */
export function ExerciseForm({
  title,
  submitLabel,
  initial,
  unit = "kg",
  equipment: equipmentChoices = DEFAULT_EQUIPMENT,
  doubled: initialDoubled,
  onSubmit,
  onDelete,
}: ExerciseFormProps) {
  const [name, setName] = useState(initial.name);
  const [equipment, setEquipment] = useState(initial.equipment ?? "");
  const [description, setDescription] = useState(initial.description ?? "");
  const [weightStep, setWeightStep] = useState(weightStepOf(initial, unit));
  const [restSec, setRestSec] = useState(initial.restSec);
  const [unilateral, setUnilateral] = useState(initial.unilateral ?? false);
  const [doubled, setDoubled] = useState(initialDoubled ?? false);
  // Un ancien exercice à deux poulies garde la première à la prochaine modification (ADR 0031).
  const [cablePosition, setCablePosition] = useState<number | undefined>(
    initial.cablePositions?.[0],
  );
  const [error, setError] = useState("");
  // « Plus d'options » s'ouvre d'office quand l'exercice a déjà l'un de ces réglages : on les voit.
  const [moreOpen, setMoreOpen] = useState(
    () =>
      Boolean(initialDoubled) ||
      Boolean(initial.unilateral) ||
      initial.restSec !== undefined ||
      Boolean(initial.description) ||
      initial.weightStep !== undefined ||
      initial.cablePositions !== undefined,
  );
  const nameInput = useRef<HTMLInputElement>(null);
  /** Champs dont le texte est invalide (cran de poulie) : l'envoi attend qu'ils soient corrigés. */
  const invalid = useRef(new Set<string>());
  const onInvalidChange = useCallback((id: string, isInvalid: boolean) => {
    if (isInvalid) invalid.current.add(id);
    else invalid.current.delete(id);
  }, []);

  useEffect(() => {
    nameInput.current?.focus();
    nameInput.current?.select();
  }, []);

  // Un équipement déjà saisi hors liste reste proposé, pour ne pas le perdre à la modification.
  const options = ["", ...equipmentOptionsFor(equipmentChoices, initial.equipment)];

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (invalid.current.size > 0) {
      // Le champ fautif est dans « Plus d'options » : on l'ouvre et on y ramène le focus, où son
      // message est déjà affiché.
      const form = event.currentTarget;
      setMoreOpen(true);
      requestAnimationFrame(() =>
        form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Donne un nom à l'exercice.");
      nameInput.current?.focus();
      return;
    }
    const isCable = equipment === "Poulie";
    onSubmit(
      {
        name: trimmed,
        equipment: equipment || undefined,
        description: description.trim() || undefined,
        restSec,
        unilateral: unilateral || undefined,
        ...(isCable && cablePosition !== undefined ? { cablePositions: [cablePosition] } : {}),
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
        <details
          open={moreOpen}
          onToggle={(event) => setMoreOpen(event.currentTarget.open)}
          className="group border-border rounded-xl border"
        >
          <summary className="hover:bg-secondary flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-3.5 font-semibold [&::-webkit-details-marker]:hidden">
            Plus d&apos;options
            <ChevronDown
              size={18}
              aria-hidden="true"
              className="group-open:rotate-180 motion-safe:transition-transform"
            />
          </summary>
          <div className="flex flex-col gap-4 px-3.5 pt-2 pb-3.5">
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
              <CableField
                label={
                  <>
                    Position de la poulie{" "}
                    <span className="text-muted-foreground font-normal">(facultatif)</span>
                  </>
                }
                buttonName="Position de la poulie"
                value={cablePosition}
                emptyHint="Vide : pas de réglage"
                onValue={setCablePosition}
                onInvalidChange={onInvalidChange}
              />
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
                    ...new Set([
                      ...SET_REST_PRESETS,
                      ...(initial.restSec ? [initial.restSec] : []),
                    ]),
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
          </div>
        </details>
        {onDelete && (
          <div className="border-border border-t pt-4">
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
      </div>
      <StickyFooter className="grid grid-cols-2">
        <SheetClose render={<Button type="button" variant="outline" className="h-12 text-base" />}>
          Annuler
        </SheetClose>
        <Button
          type="submit"
          className="bg-primary text-primary-foreground h-12 text-base font-semibold"
        >
          {submitLabel}
        </Button>
      </StickyFooter>
    </form>
  );
}
