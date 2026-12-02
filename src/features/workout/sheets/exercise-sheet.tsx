"use client";

import { addVariant, type VariantToAdd } from "@/domain/add-variant";
import { editExercise, isDoubled } from "@/domain/edit-exercise";
import type { ExerciseVariant } from "@/domain/exercise-library";
import { addExercise, createExercise, createSet } from "@/domain/operations";
import type { ExerciseRef, WorkoutSet } from "@/domain/workout";
import { scrollBehavior } from "@/lib/motion";
import { splitEntry, type CatalogEntry, type PickOptions } from "../exercise-catalog";
import type { ExerciseCatalog } from "../use-exercise-catalog";
import { AddExercise } from "./add-exercise";
import { ExerciseForm } from "./exercise-form";
import type { ExerciseSheetState, SheetSession, SheetState } from "./sheet-state";

const uuid = () => crypto.randomUUID();

function scrollToEnd() {
  const behavior = scrollBehavior();
  requestAnimationFrame(() => window.scrollTo({ top: document.body.scrollHeight, behavior }));
}

interface ExerciseSheetProps {
  sheet: ExerciseSheetState;
  session: SheetSession;
  catalog: ExerciseCatalog;
  announce: (text: string) => void;
  onOpen: (next: SheetState) => void;
  onClose: () => void;
  onDeleteExercise: (exerciseId: string) => void;
}

/** Les feuilles d'un exercice : l'ajouter depuis le catalogue, le créer, le modifier. */
export function ExerciseSheet({
  sheet,
  session,
  catalog,
  announce,
  onOpen,
  onClose,
  onDeleteExercise,
}: ExerciseSheetProps) {
  const { workout, apply, now } = session;

  function pushExercise(exercise: ExerciseRef, firstSet: Partial<WorkoutSet>, doubled?: boolean) {
    const at = now();
    // Calculé ici, pas en valeur par défaut du paramètre : React Compiler renoncerait à tout le composant.
    const multiplier = (doubled ?? firstSet.multiplier === 2) ? 2 : 1;
    const sets = [createSet(uuid(), { ...firstSet, multiplier })];
    const item = createExercise({ id: uuid(), now: at, exercise, sets });
    apply((w) => addExercise(w, item, at), "Exercice ajouté");
    onClose();
    scrollToEnd();
  }

  function pickExercise(exercise: ExerciseRef, options: PickOptions) {
    const { exercise: ref, firstSet } = catalog.seed(exercise, options);
    pushExercise(ref, firstSet);
  }

  /**
   * Ajoute une variante de la bibliothèque comme série de son exercice : à la séance si l'exercice
   * y est déjà, sinon l'exercice est ajouté avec cette série. La feuille reste ouverte pour enchaîner
   * les variantes (ADR 0034).
   */
  function pickVariant(entry: CatalogEntry, variant: ExerciseVariant) {
    const { exercise, options } = splitEntry(entry);
    const toAdd: VariantToAdd = {
      exercise,
      variant,
      defaults: catalog.defaultsFor(options.defaults),
      doubled: options.doubled,
      setId: uuid(),
      itemId: uuid(),
    };
    const at = now();
    apply((w) => addVariant(w, toAdd, at), "Variante ajoutée");
    announce(`${variant.name} ajoutée à ${exercise.name}`);
  }

  switch (sheet.kind) {
    case "edit-exercise": {
      const exercise = workout.items.find((item) => item.id === sheet.exerciseId);
      if (exercise?.type !== "exercise") return null;
      return (
        <ExerciseForm
          title="Modifier l'exercice"
          submitLabel="Enregistrer"
          initial={exercise.exercise}
          equipment={catalog.equipment}
          doubled={isDoubled(exercise)}
          onSubmit={(next, { doubled }) => {
            apply(
              (w) => editExercise(w, exercise.id, { exercise: next, doubled }, now()),
              "Exercice modifié",
            );
            onClose();
          }}
          onDelete={() => {
            onClose();
            onDeleteExercise(exercise.id);
          }}
        />
      );
    }
    case "add-exercise":
      return (
        <AddExercise
          catalog={catalog.entries}
          onPick={pickExercise}
          onPickVariant={pickVariant}
          onCreate={(name) => {
            const { exercise, doubled, firstSet } = catalog.seed({ name });
            onOpen({ kind: "new-exercise", initial: exercise, doubled, firstSet });
          }}
          onCustomize={(entry, options) => {
            const { exercise, doubled, firstSet } = catalog.seed(entry, options);
            onOpen({ kind: "new-exercise", initial: exercise, variantOf: true, doubled, firstSet });
          }}
        />
      );
    case "new-exercise":
      return (
        <ExerciseForm
          title={sheet.variantOf ? "Ajouter avec d'autres réglages" : "Nouvel exercice"}
          submitLabel={workout.template ? "Ajouter à la routine" : "Ajouter à la séance"}
          initial={sheet.initial}
          equipment={catalog.equipment}
          doubled={sheet.doubled}
          onSubmit={(exercise, { doubled }) =>
            pushExercise(exercise, sheet.firstSet ?? {}, doubled)
          }
        />
      );
    default:
      sheet satisfies never;
      return null;
  }
}
