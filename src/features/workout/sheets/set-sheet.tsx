"use client";

import { findExercise } from "@/domain/find-exercise";
import { addSetWith, createSet, updateSet } from "@/domain/operations";
import { DEFAULT_SET_REST_SEC } from "@/domain/set-rest";
import { RestForm } from "./rest-form";
import { SetVariantForm } from "./set-variant-form";
import type { EditableSession, SetSheetState } from "./sheet-state";

interface SetSheetProps {
  sheet: SetSheetState;
  session: EditableSession;
  onClose: () => void;
  onAddExercise: () => void;
}

/** Les feuilles d'une série : l'ajouter, régler sa pause ou sa variante. */
export function SetSheet({ sheet, session, onClose, onAddExercise }: SetSheetProps) {
  const { workout, apply, now } = session;
  const exercise = findExercise(workout.items, sheet.exerciseId);
  if (!exercise) return null;

  if (sheet.kind === "add-set") {
    const model = exercise.sets.at(-1) ?? createSet("modele");
    return (
      <SetVariantForm
        mode="add"
        setNumber={exercise.sets.length + 1}
        set={model}
        exercise={exercise.exercise}
        canChain={exercise.sets.length > 0}
        onSubmit={({ chained, ...values }) => {
          const { reps, weight, label, cablePositions } = values;
          const added = {
            reps,
            weight,
            unit: model.unit,
            multiplier: model.multiplier,
            label,
            cablePositions,
          };
          apply(
            (w) => addSetWith(w, exercise.id, crypto.randomUUID(), added, chained, now()),
            "Série ajoutée",
          );
          onClose();
        }}
      />
    );
  }

  const index = exercise.sets.findIndex((candidate) => candidate.id === sheet.setId);
  const set = exercise.sets[index];
  if (!set) return null;

  if (sheet.kind === "set-rest") {
    const patch = (restSec: number | undefined) => {
      apply((w) => updateSet(w, exercise.id, set.id, { restSec }, now()), "Pause modifiée");
      onClose();
    };
    return (
      <RestForm
        mode={{
          kind: "set",
          durationSec: set.restSec || exercise.exercise.restSec || DEFAULT_SET_REST_SEC,
          setNumber: index + 1,
          overridden: set.restSec !== undefined,
        }}
        onAddExercise={onAddExercise}
        onSubmit={({ durationSec }) => patch(durationSec)}
        onReset={() => patch(undefined)}
      />
    );
  }

  // Une nouvelle feuille de série oubliée ici ne compile pas.
  sheet.kind satisfies "set-variant";
  return (
    <SetVariantForm
      mode="edit"
      setNumber={index + 1}
      set={set}
      exercise={exercise.exercise}
      canChain={index < exercise.sets.length - 1}
      onSubmit={({ label, cablePositions, chained }) => {
        // 0 : enchaînée. Désenchaînée, la série reprend la pause de l'exercice.
        const restSec = chained ? 0 : set.restSec || undefined;
        apply(
          (w) => updateSet(w, exercise.id, set.id, { label, cablePositions, restSec }, now()),
          "Série modifiée",
        );
        onClose();
      }}
    />
  );
}
