import {
  seedExercise,
  variantSetValues,
  type ExerciseDefaults,
  type ExerciseVariant,
} from "./exercise-library";
import { normalize } from "./exercise-name";
import {
  addExercise,
  addSetWith,
  createExercise,
  createSet,
  type OperationResult,
} from "./operations";
import type { ExerciseItem, ExerciseRef, IsoDateTime, Workout } from "./workout";

export interface VariantToAdd {
  exercise: ExerciseRef;
  variant: ExerciseVariant;
  /** Réglages de l'exercice, déjà résolus (`resolveDefaults`). */
  defaults: ExerciseDefaults;
  /** Connu par l'historique ; absent = réglage par défaut. */
  doubled: boolean | undefined;
  /** Identifiant de la série ajoutée. */
  setId: string;
  /** Identifiant de l'exercice, s'il faut le créer. */
  itemId: string;
}

/**
 * Ajoute une variante de la bibliothèque comme série de son exercice (ADR 0034) : à la suite si
 * l'exercice est déjà dans la séance (même nom, sans casse ni accents), sinon avec l'exercice. À la
 * suite, la série garde l'unité et le multiplicateur de la dernière.
 */
export function addVariant(
  workout: Workout,
  { exercise, variant, defaults, doubled, setId, itemId }: VariantToAdd,
  now: IsoDateTime,
): OperationResult {
  const values = variantSetValues(variant, defaults);
  const existing = workout.items.find(
    (item): item is ExerciseItem =>
      item.type === "exercise" && normalize(item.exercise.name) === normalize(exercise.name),
  );
  if (existing) {
    const last = existing.sets.at(-1);
    const unit = last?.unit ?? values.unit;
    const multiplier = last?.multiplier ?? values.multiplier;
    return addSetWith(workout, existing.id, setId, { ...values, unit, multiplier }, false, now);
  }
  const seeded = seedExercise(exercise, defaults, doubled);
  const set = createSet(setId, { ...values, multiplier: seeded.doubled ? 2 : 1 });
  const item = createExercise({ id: itemId, now, exercise: seeded.exercise, sets: [set] });
  return addExercise(workout, item, now);
}
