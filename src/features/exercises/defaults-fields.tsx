"use client";

import { useEffect, useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { normalizeWeightStep, type ExerciseDefaults } from "@/domain/exercise-library";
import { SET_REST_PRESETS } from "@/domain/set-rest";
import { DEFAULT_WEIGHT_STEP, WEIGHT_STEPS } from "@/domain/weight-step";
import type { WeightUnit } from "@/domain/workout";
import { formatClock, formatNumber } from "@/lib/format";
import { Chip } from "../workout/chip";

interface DefaultsFieldsProps {
  value: ExerciseDefaults;
  onChange: (next: ExerciseDefaults) => void;
  /** Signale un champ numérique invalide (ou corrigé) : la fiche attend avant de s'enregistrer. Stable. */
  onInvalidChange?: (id: string, invalid: boolean) => void;
}

const UNITS: WeightUnit[] = ["kg", "lb"];

/** Nombre saisi : la valeur n'est transmise que si elle est valide, le texte reste libre entre-temps. */
function NumberField({
  label,
  value,
  min,
  integer,
  onValid,
  onInvalidChange,
}: {
  label: string;
  value: number;
  min: number;
  integer?: boolean;
  onValid: (value: number) => void;
  onInvalidChange?: (id: string, invalid: boolean) => void;
}) {
  const id = useId();
  const [text, setText] = useState(String(value).replace(".", ","));
  const parsed = Number(text.replace(",", "."));
  const invalid = text.trim() === "" || !Number.isFinite(parsed) || parsed < min;
  const errorId = `${id}-error`;
  useEffect(() => {
    onInvalidChange?.(id, invalid);
    return () => onInvalidChange?.(id, false);
  }, [id, invalid, onInvalidChange]);
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        inputMode={integer ? "numeric" : "decimal"}
        value={text}
        aria-invalid={invalid}
        aria-describedby={errorId}
        onChange={(event) => {
          setText(event.target.value);
          const next = Number(event.target.value.replace(",", "."));
          if (event.target.value.trim() !== "" && Number.isFinite(next) && next >= min) {
            onValid(integer ? Math.round(next) : next);
          }
        }}
        className="border-input h-12 text-base md:text-base"
      />
      {/* Le texte invalide reste affiché avec son message : rien n'est remis à zéro en silence, et
          l'enregistrement de l'exercice attend qu'il soit corrigé. */}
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

/**
 * Les réglages par défaut d'un exercice : les mêmes champs pour le réglage global et pour un
 * exercice (qui affiche alors les valeurs résolues). Un pas par défaut de l'unité n'est pas écrit.
 */
export function DefaultsFields({ value, onChange, onInvalidChange }: DefaultsFieldsProps) {
  const group = useId();
  const step = value.weightStep ?? DEFAULT_WEIGHT_STEP[value.unit];
  const steps = [...new Set([...WEIGHT_STEPS[value.unit], step])].sort((a, b) => a - b);
  const rest = value.restSec ?? 0;
  const restOptions = [...new Set([...SET_REST_PRESETS, ...(rest > 0 ? [rest] : [])])].sort(
    (a, b) => a - b,
  );

  const set = (patch: Partial<ExerciseDefaults>) => onChange({ ...value, ...patch });

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Unité du poids</legend>
        <div className="flex flex-wrap gap-2">
          {UNITS.map((unit) => (
            <Chip
              key={unit}
              name={`${group}-unit`}
              value={unit}
              checked={value.unit === unit}
              onChange={() => {
                // Le pas suit l'unité : celui de l'ancienne n'a pas de sens dans la nouvelle.
                const { weightStep: _step, ...others } = value;
                onChange({ ...others, unit });
              }}
            >
              {unit}
            </Chip>
          ))}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Pas du poids ({value.unit})</legend>
        <div className="flex flex-wrap gap-2">
          {steps.map((option) => (
            <Chip
              key={option}
              name={`${group}-step`}
              value={String(option)}
              checked={step === option}
              onChange={() => {
                const next = normalizeWeightStep(value.unit, option);
                const { weightStep: _step, ...others } = value;
                onChange(next === undefined ? others : { ...others, weightStep: next });
              }}
            >
              {formatNumber(option)}
            </Chip>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <NumberField
          label="Répétitions de départ"
          value={value.reps}
          min={1}
          integer
          onValid={(reps) => set({ reps })}
          onInvalidChange={onInvalidChange}
        />
        <NumberField
          label={`Poids de départ (${value.unit})`}
          value={value.weight}
          min={0}
          onValid={(weight) => set({ weight })}
          onInvalidChange={onInvalidChange}
        />
      </div>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Repos entre les séries</legend>
        <div className="flex flex-wrap gap-2">
          <Chip
            name={`${group}-rest`}
            value="0"
            checked={rest === 0}
            onChange={() => {
              const { restSec: _rest, ...others } = value;
              onChange(others);
            }}
          >
            Aucun
          </Chip>
          {restOptions.map((seconds) => (
            <Chip
              key={seconds}
              name={`${group}-rest`}
              value={String(seconds)}
              checked={rest === seconds}
              onChange={() => set({ restSec: seconds })}
            >
              {formatClock(seconds)}
            </Chip>
          ))}
        </div>
      </fieldset>
      <label className="flex min-h-12 items-center gap-3 text-sm font-medium">
        <input
          type="checkbox"
          checked={value.unilateral}
          onChange={(event) => set({ unilateral: event.target.checked })}
          className="accent-primary size-6 shrink-0"
        />
        <span>
          Exercice unilatéral
          <span className="text-muted-foreground block font-normal">
            Chaque série se fait à gauche puis à droite : elle compte pour deux.
          </span>
        </span>
      </label>
      <label className="flex min-h-12 items-center gap-3 text-sm font-medium">
        <input
          type="checkbox"
          checked={value.doubled}
          onChange={(event) => set({ doubled: event.target.checked })}
          className="accent-primary size-6 shrink-0"
        />
        <span>
          2 éléments chargés
          <span className="text-muted-foreground block font-normal">
            Haltères, poulies : le poids est noté par élément, le total s&apos;affiche.
          </span>
        </span>
      </label>
    </div>
  );
}
