import type { ExerciseItem, RestItem, WorkoutItem } from "./workout";

/** Durées proposées pour la pause entre deux séries, en secondes. */
export const SET_REST_PRESETS: readonly number[] = [30, 45, 60, 90, 120, 180];

/** Durée proposée, en secondes, quand ni la série ni l'exercice n'ont de pause. */
export const DEFAULT_SET_REST_SEC = 90;

/**
 * Pause à prendre après la série `index` d'un exercice (ADR 0014) : celle de la série, sinon celle
 * de l'exercice, sinon aucune (0). Après la dernière série, c'est la pause entre exercices (ADR
 * 0005) qui prend le relais : voir `restAfterExercise`, que la validation de la dernière série lance
 * (ADR 0028).
 */
export function restAfterSet(exercise: ExerciseItem, index: number): number {
  const set = exercise.sets[index];
  if (!set || index >= exercise.sets.length - 1) return 0;
  return set.restSec ?? exercise.exercise.restSec ?? 0;
}

/** La série s'enchaîne sans pause avec la suivante (dropset, ADR 0024). */
export function isChainedToNext(exercise: ExerciseItem, index: number): boolean {
  return index < exercise.sets.length - 1 && exercise.sets[index]?.restSec === 0;
}

/**
 * La pause entre exercices qui suit l'exercice (ADR 0005), s'il y en a une : c'est l'élément juste
 * après lui dans la séance. Le dernier exercice, ou un exercice suivi directement d'un autre, n'en
 * a pas.
 */
export function restAfterExercise(
  items: readonly WorkoutItem[],
  exerciseId: string,
): RestItem | undefined {
  const index = items.findIndex((item) => item.id === exerciseId);
  const next = index >= 0 ? items[index + 1] : undefined;
  return next?.type === "rest" ? next : undefined;
}

/** Une pause à lancer : l'identifiant de sa série ou de sa pause entre exercices, et sa durée. */
export interface RestToStart {
  id: string;
  seconds: number;
}

/**
 * La pause que lance la validation d'une série : la sienne (ADR 0014), ou, après la dernière série, la
 * pause entre exercices qui suit (ADR 0028). Aucune si rien n'est réglé.
 */
export function restToStart(
  items: readonly WorkoutItem[],
  exercise: ExerciseItem,
  setId: string,
): RestToStart | undefined {
  const index = exercise.sets.findIndex((set) => set.id === setId);
  const seconds = restAfterSet(exercise, index);
  if (seconds > 0) return { id: setId, seconds };
  if (index !== exercise.sets.length - 1) return undefined;
  const between = restAfterExercise(items, exercise.id);
  return between && { id: between.id, seconds: between.durationSec };
}

/**
 * La pause `id` (celle d'une série, ou une pause entre exercices) est encore dans la séance. Une série
 * devenue la dernière n'a plus de pause, même si elle existe toujours : voir `restAfterSet`.
 */
export function hasRest(items: readonly WorkoutItem[], id: string): boolean {
  return items.some((item) =>
    item.type === "rest"
      ? item.id === id
      : item.sets.some((set, index) => set.id === id && restAfterSet(item, index) > 0),
  );
}
