import { countItemsSets } from "./set-count";
import type { ExerciseItem, Workout, WorkoutSet, WeightUnit } from "./workout";

/** Un total par unité : une séance peut mêler kg et lb, on ne les additionne jamais entre eux. */
export type UnitTotals = Partial<Record<WeightUnit, number>>;

/** Au-delà de 12 répétitions, la formule d'Epley estime mal la charge maximale : on ne l'affiche pas. */
export const MAX_REPS_FOR_ONE_REP_MAX = 12;

const round = (value: number) => Math.round(value * 100) / 100;

/** Charge totale soulevée à chaque répétition : poids noté par élément × éléments chargés. */
export function setLoad(set: Pick<WorkoutSet, "weight" | "multiplier">): number {
  return round(set.weight * set.multiplier);
}

/**
 * Volume d'une série : répétitions × charge totale, et deux fois pour un exercice unilatéral (la
 * série se fait à gauche puis à droite).
 */
export function setVolume(
  set: Pick<WorkoutSet, "reps" | "weight" | "multiplier">,
  unilateral: boolean,
): number {
  return round(set.reps * setLoad(set) * (unilateral ? 2 : 1));
}

/**
 * Charge maximale sur une répétition, estimée par la formule d'Epley (charge × (1 + reps / 30)).
 * `undefined` sans répétition ou au-delà de 12 : l'estimation y est trop incertaine.
 */
export function estimatedOneRepMax(load: number, reps: number): number | undefined {
  if (reps < 1 || reps > MAX_REPS_FOR_ONE_REP_MAX || load <= 0) return undefined;
  return reps === 1 ? load : Math.round(load * (1 + reps / 30) * 2) / 2;
}

export interface SetSummary {
  set: WorkoutSet;
  /** Rang dans l'exercice, à partir de 1. */
  rank: number;
  /** Charge totale par répétition (poids × éléments chargés). */
  load: number;
  /** Volume de la série ; `undefined` si elle n'est pas validée (elle n'est pas comptée). */
  volume: number | undefined;
}

export interface ExerciseSummary {
  id: string;
  name: string;
  equipment?: string;
  unilateral: boolean;
  sets: SetSummary[];
  /** Séries validées / séries prévues (une série unilatérale compte pour deux, comme à l'écran). */
  doneSets: number;
  totalSets: number;
  /** Ne comptent que les séries validées. */
  volume: UnitTotals;
  topLoad: UnitTotals;
  oneRepMax: UnitTotals;
}

export interface WorkoutSummary {
  exercises: ExerciseSummary[];
  doneSets: number;
  totalSets: number;
  volume: UnitTotals;
}

function add(totals: UnitTotals, unit: WeightUnit, value: number): void {
  totals[unit] = round((totals[unit] ?? 0) + value);
}

function max(totals: UnitTotals, unit: WeightUnit, value: number): void {
  totals[unit] = Math.max(totals[unit] ?? 0, value);
}

function summarizeExercise(item: ExerciseItem): ExerciseSummary {
  const unilateral = Boolean(item.exercise.unilateral);
  const volume: UnitTotals = {};
  const topLoad: UnitTotals = {};
  const oneRepMax: UnitTotals = {};
  const sets = item.sets.map((set, index): SetSummary => {
    const load = setLoad(set);
    if (!set.done) return { set, rank: index + 1, load, volume: undefined };
    const setTotal = setVolume(set, unilateral);
    add(volume, set.unit, setTotal);
    max(topLoad, set.unit, load);
    const estimate = estimatedOneRepMax(load, set.reps);
    if (estimate !== undefined) max(oneRepMax, set.unit, estimate);
    return { set, rank: index + 1, load, volume: setTotal };
  });
  const side = unilateral ? 2 : 1;
  return {
    id: item.id,
    name: item.exercise.name,
    equipment: item.exercise.equipment,
    unilateral,
    sets,
    doneSets: item.sets.filter((set) => set.done).length * side,
    totalSets: item.sets.length * side,
    volume,
    topLoad,
    oneRepMax,
  };
}

/** Synthèse d'une séance : volume, séries validées, et le détail de chaque exercice. */
export function summarizeWorkout(workout: Workout): WorkoutSummary {
  const exercises = workout.items
    .filter((item): item is ExerciseItem => item.type === "exercise")
    .map(summarizeExercise);
  const volume: UnitTotals = {};
  for (const exercise of exercises) {
    for (const unit of ["kg", "lb"] as const) {
      const value = exercise.volume[unit];
      if (value !== undefined) add(volume, unit, value);
    }
  }
  return {
    exercises,
    doneSets: countItemsSets(workout.items, true),
    totalSets: countItemsSets(workout.items),
    volume,
  };
}
