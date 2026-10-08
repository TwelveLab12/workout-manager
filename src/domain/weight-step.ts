import type { ExerciseRef, WeightUnit, WorkoutSet } from "./workout";

/** Pas proposés pour régler le poids : du plus fin (micro-charge) au plus gros. */
export const WEIGHT_STEPS: Record<WeightUnit, readonly number[]> = {
  kg: [0.25, 0.5, 1, 1.25, 2.5, 5],
  lb: [0.5, 1, 2.5, 5, 10],
};

/** Pas par défaut, celui d'avant le réglage par exercice. */
export const DEFAULT_WEIGHT_STEP: Record<WeightUnit, number> = { kg: 2.5, lb: 5 };

export function weightStepOf(exercise: ExerciseRef, unit: WeightUnit): number {
  const step = exercise.weightStep;
  return step !== undefined && step > 0 ? step : DEFAULT_WEIGHT_STEP[unit];
}

/** Charge totale d'une série : le poids par élément multiplié par le nombre d'éléments chargés. */
export function totalWeight(set: Pick<WorkoutSet, "weight" | "multiplier">): number {
  return Math.round(set.weight * set.multiplier * 1000) / 1000;
}

/** Applique `direction` pas au poids, sans descendre sous zéro ni dériver (0,1 + 0,2…). */
export function stepWeight(weight: number, direction: -1 | 1, step: number): number {
  return Math.max(0, Math.round((weight + direction * step) * 1000) / 1000);
}
