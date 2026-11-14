import { validateItems, type LockIssue, type WorkoutIssue } from "./rules";
import type {
  ExerciseItem,
  ExerciseRef,
  IsoDateTime,
  RestItem,
  Workout,
  WorkoutItem,
  WorkoutSet,
} from "./workout";

// Opérations pures : elles ne modifient jamais leur entrée et reçoivent l'identifiant et
// l'horodatage à poser (`id`, `now`), ce qui les garde déterministes et testables. Toute opération
// qui pourrait casser les règles de `rules.ts` renvoie un échec au lieu d'un état invalide.

export type OperationResult =
  { ok: true; workout: Workout } | { ok: false; issues: (WorkoutIssue | LockIssue)[] };

/** Valeurs d'une série ajoutée sur un exercice qui n'en a pas encore (maquette de la séance). */
export const DEFAULT_SET = { reps: 8, weight: 20, unit: "kg", multiplier: 1 } as const;

export function createWorkout(input: {
  id: string;
  date: string;
  now: IsoDateTime;
  name?: string;
  notes?: string;
}): Workout {
  const { id, date, now, name, notes } = input;
  return {
    id,
    date,
    name,
    notes,
    endedAt: null,
    items: [],
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

export function createExercise(input: {
  id: string;
  now: IsoDateTime;
  exercise: ExerciseRef;
  sets?: WorkoutSet[];
}): ExerciseItem {
  const { id, now, exercise, sets = [] } = input;
  return { type: "exercise", id, exercise, sets, createdAt: now, updatedAt: now, deletedAt: null };
}

export function createRest(input: { id: string; now: IsoDateTime; durationSec: number }): RestItem {
  const { id, now, durationSec } = input;
  return { type: "rest", id, durationSec, createdAt: now, updatedAt: now, deletedAt: null };
}

export function createSet(id: string, values: Partial<Omit<WorkoutSet, "id">> = {}): WorkoutSet {
  return { id, ...DEFAULT_SET, done: false, ...values };
}

/**
 * Point de passage de toute modification du contenu (éléments, séries, validations) : une séance
 * terminée est verrouillée, seuls son libellé, sa date et sa reprise (`reopenWorkout`) restent
 * possibles.
 */
function commit(workout: Workout, items: WorkoutItem[], now: IsoDateTime): OperationResult {
  if (workout.endedAt) return { ok: false, issues: [{ code: "workout-ended" }] };
  const issues = validateItems(items);
  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, workout: { ...workout, items, updatedAt: now } };
}

function indexOfItem(workout: Workout, itemId: string): number {
  return workout.items.findIndex((item) => item.id === itemId);
}

function updateExercise(
  workout: Workout,
  exerciseId: string,
  now: IsoDateTime,
  change: (exercise: ExerciseItem) => ExerciseItem | WorkoutIssue,
): OperationResult {
  const index = indexOfItem(workout, exerciseId);
  const item = workout.items[index];
  if (item?.type !== "exercise") {
    return { ok: false, issues: [{ code: "item-not-found", itemId: exerciseId }] };
  }
  const changed = change(item);
  if ("code" in changed) return { ok: false, issues: [changed] };
  const items = workout.items.map((existing, i) =>
    i === index ? { ...changed, updatedAt: now } : existing,
  );
  return commit(workout, items, now);
}

// --- Éléments de la séance -------------------------------------------------------------------

export function addExercise(
  workout: Workout,
  exercise: ExerciseItem,
  now: IsoDateTime,
): OperationResult {
  return commit(workout, [...workout.items, exercise], now);
}

/** Insère une pause juste après un exercice. Échoue si elle serait dernière ou consécutive. */
export function insertRestAfter(
  workout: Workout,
  exerciseId: string,
  rest: RestItem,
  now: IsoDateTime,
): OperationResult {
  const index = indexOfItem(workout, exerciseId);
  if (workout.items[index]?.type !== "exercise") {
    return { ok: false, issues: [{ code: "item-not-found", itemId: exerciseId }] };
  }
  const items = [...workout.items.slice(0, index + 1), rest, ...workout.items.slice(index + 1)];
  return commit(workout, items, now);
}

export function updateRestDuration(
  workout: Workout,
  restId: string,
  durationSec: number,
  now: IsoDateTime,
): OperationResult {
  const index = indexOfItem(workout, restId);
  const item = workout.items[index];
  if (item?.type !== "rest") {
    return { ok: false, issues: [{ code: "item-not-found", itemId: restId }] };
  }
  const items = workout.items.map((existing, i) =>
    i === index ? { ...item, durationSec, updatedAt: now } : existing,
  );
  return commit(workout, items, now);
}

export function removeRest(workout: Workout, restId: string, now: IsoDateTime): OperationResult {
  const index = indexOfItem(workout, restId);
  if (workout.items[index]?.type !== "rest") {
    return { ok: false, issues: [{ code: "item-not-found", itemId: restId }] };
  }
  return commit(
    workout,
    workout.items.filter((_, i) => i !== index),
    now,
  );
}

/**
 * Retire un exercice et la pause qui lui était voisine (la suivante, sinon la précédente), pour
 * que la pause ne reste pas orpheline.
 */
export function removeExercise(
  workout: Workout,
  exerciseId: string,
  now: IsoDateTime,
): OperationResult {
  const index = indexOfItem(workout, exerciseId);
  if (workout.items[index]?.type !== "exercise") {
    return { ok: false, issues: [{ code: "item-not-found", itemId: exerciseId }] };
  }
  const neighbour =
    workout.items[index + 1]?.type === "rest"
      ? index + 1
      : workout.items[index - 1]?.type === "rest"
        ? index - 1
        : -1;
  return commit(
    workout,
    workout.items.filter((_, i) => i !== index && i !== neighbour),
    now,
  );
}

/** Déplace un élément à `toIndex`. Échoue si la nouvelle disposition viole la règle des pauses. */
export function moveItem(
  workout: Workout,
  itemId: string,
  toIndex: number,
  now: IsoDateTime,
): OperationResult {
  const from = indexOfItem(workout, itemId);
  const item = workout.items[from];
  if (!item || toIndex < 0 || toIndex >= workout.items.length) {
    return { ok: false, issues: [{ code: "item-not-found", itemId }] };
  }
  const items = workout.items.filter((_, i) => i !== from);
  items.splice(toIndex, 0, item);
  return commit(workout, items, now);
}

/**
 * Déplace un exercice à la position `toIndex` parmi les exercices (0 = le premier). Les pauses
 * gardent leur place entre les mêmes positions : seuls les exercices permutent, la règle des pauses
 * reste donc toujours respectée.
 */
export function moveExercise(
  workout: Workout,
  exerciseId: string,
  toIndex: number,
  now: IsoDateTime,
): OperationResult {
  const exercises = workout.items.filter((item): item is ExerciseItem => item.type === "exercise");
  const from = exercises.findIndex((item) => item.id === exerciseId);
  const moved = exercises[from];
  if (!moved || toIndex < 0 || toIndex >= exercises.length) {
    return { ok: false, issues: [{ code: "item-not-found", itemId: exerciseId }] };
  }
  if (from === toIndex) return { ok: true, workout };
  const order = exercises.filter((_, i) => i !== from);
  order.splice(toIndex, 0, moved);
  let next = 0;
  const items = workout.items.map((item) => (item.type === "exercise" ? order[next++]! : item));
  return commit(workout, items, now);
}

export function updateExerciseRef(
  workout: Workout,
  exerciseId: string,
  exercise: ExerciseRef,
  now: IsoDateTime,
): OperationResult {
  return updateExercise(workout, exerciseId, now, (item) => ({ ...item, exercise }));
}

// --- Séries ----------------------------------------------------------------------------------

/** Ajoute une série qui reprend les valeurs de la dernière, ou `DEFAULT_SET` s'il n'y en a pas. */
export function addSet(
  workout: Workout,
  exerciseId: string,
  setId: string,
  now: IsoDateTime,
): OperationResult {
  return updateExercise(workout, exerciseId, now, (item) => {
    const last = item.sets.at(-1);
    const { id: _id, done: _done, ...values } = last ?? createSet(setId);
    return { ...item, sets: [...item.sets, createSet(setId, values)] };
  });
}

/**
 * Ajoute une série aux valeurs données (reps, poids, variante, poulie…) à la fin de l'exercice.
 * `chainPrevious` règle la série précédente sur « sans pause » : le dropset commence là.
 */
export function addSetWith(
  workout: Workout,
  exerciseId: string,
  setId: string,
  values: Partial<Omit<WorkoutSet, "id" | "done">>,
  chainPrevious: boolean,
  now: IsoDateTime,
): OperationResult {
  return updateExercise(workout, exerciseId, now, (item) => {
    const sets = chainPrevious
      ? item.sets.map((set, i) => (i === item.sets.length - 1 ? { ...set, restSec: 0 } : set))
      : item.sets;
    return { ...item, sets: [...sets, createSet(setId, values)] };
  });
}

/** Duplique une série juste après elle (non cochée). */
export function duplicateSet(
  workout: Workout,
  exerciseId: string,
  setId: string,
  newSetId: string,
  now: IsoDateTime,
): OperationResult {
  return updateExercise(workout, exerciseId, now, (item) => {
    const index = item.sets.findIndex((set) => set.id === setId);
    const source = item.sets[index];
    if (!source) return { code: "set-not-found", itemId: exerciseId, setId };
    const sets = [...item.sets];
    sets.splice(index + 1, 0, { ...source, id: newSetId, done: false });
    return { ...item, sets };
  });
}

export function updateSet(
  workout: Workout,
  exerciseId: string,
  setId: string,
  patch: Partial<Omit<WorkoutSet, "id">>,
  now: IsoDateTime,
): OperationResult {
  return updateExercise(workout, exerciseId, now, (item) => {
    if (!item.sets.some((set) => set.id === setId)) {
      return { code: "set-not-found", itemId: exerciseId, setId };
    }
    return {
      ...item,
      sets: item.sets.map((set) => (set.id === setId ? { ...set, ...patch } : set)),
    };
  });
}

/** Déplace une série à la position `toIndex` de son exercice (0 = la première), avec ses réglages. */
export function moveSet(
  workout: Workout,
  exerciseId: string,
  setId: string,
  toIndex: number,
  now: IsoDateTime,
): OperationResult {
  return updateExercise(workout, exerciseId, now, (item) => {
    const from = item.sets.findIndex((set) => set.id === setId);
    const moved = item.sets[from];
    if (!moved) return { code: "set-not-found", itemId: exerciseId, setId };
    if (toIndex < 0 || toIndex >= item.sets.length) {
      return { code: "set-not-found", itemId: exerciseId, setId };
    }
    const sets = item.sets.filter((_, i) => i !== from);
    sets.splice(toIndex, 0, moved);
    return { ...item, sets };
  });
}

/** Règle le nombre d'éléments chargés de toutes les séries (il se règle par exercice). */
export function setExerciseMultiplier(
  workout: Workout,
  exerciseId: string,
  multiplier: 1 | 2,
  now: IsoDateTime,
): OperationResult {
  return updateExercise(workout, exerciseId, now, (item) => ({
    ...item,
    sets: item.sets.map((set) => ({ ...set, multiplier })),
  }));
}

export function removeSet(
  workout: Workout,
  exerciseId: string,
  setId: string,
  now: IsoDateTime,
): OperationResult {
  return updateExercise(workout, exerciseId, now, (item) => {
    if (!item.sets.some((set) => set.id === setId)) {
      return { code: "set-not-found", itemId: exerciseId, setId };
    }
    return { ...item, sets: item.sets.filter((set) => set.id !== setId) };
  });
}

// --- Modèles ----------------------------------------------------------------------------------

/** Copie des éléments avec de nouveaux identifiants et toutes les séries à valider. */
function freshItems(items: WorkoutItem[], now: IsoDateTime, uuid: () => string): WorkoutItem[] {
  return items.map((item) =>
    item.type === "rest"
      ? { ...item, id: uuid(), createdAt: now, updatedAt: now }
      : {
          ...item,
          id: uuid(),
          createdAt: now,
          updatedAt: now,
          sets: item.sets.map((set) => ({ ...set, id: uuid(), done: false })),
        },
  );
}

/**
 * Enregistre la structure d'une séance (exercices, ordre, séries, charges et réglages prévus)
 * comme modèle : sans validation des séries, terminaison, notes ni horodatages d'exécution.
 */
export function createTemplate(input: {
  workout: Workout;
  id: string;
  name: string;
  now: IsoDateTime;
  uuid: () => string;
}): Workout {
  const { workout, id, name, now, uuid } = input;
  return {
    id,
    date: workout.date,
    name: name.trim() || undefined,
    template: true,
    endedAt: null,
    items: freshItems(workout.items, now, uuid),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

/**
 * Modèle vide, créé sans séance d'origine (ADR 0045) : daté du jour de sa création, la colonne
 * `date` étant obligatoire (ADR 0027).
 */
export function createEmptyTemplate(input: {
  id: string;
  date: string;
  name: string;
  now: IsoDateTime;
}): Workout {
  const { id, date, name, now } = input;
  return { ...createWorkout({ id, date, now }), name: name.trim() || undefined, template: true };
}

/**
 * Initialise une séance en cours, à la date donnée, depuis un modèle (qui reste inchangé). La
 * séance garde la référence du modèle (ADR 0047).
 */
export function createWorkoutFromTemplate(input: {
  template: Workout;
  id: string;
  date: string;
  now: IsoDateTime;
  uuid: () => string;
}): Workout {
  const { template, id, date, now, uuid } = input;
  return {
    id,
    date,
    name: template.name,
    templateId: template.id,
    endedAt: null,
    items: freshItems(template.items, now, uuid),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

/**
 * Remplace la structure d'un modèle par celle d'une séance (ADR 0047), comme `createTemplate` :
 * séries à valider, sans notes ni horodatages d'exécution. Le modèle garde son identité (id, nom,
 * date, création) ; seul `updatedAt` avance, ce qui suffit à la synchro (la plus récente gagne).
 */
export function updateTemplateFromWorkout(input: {
  template: Workout;
  workout: Workout;
  now: IsoDateTime;
  uuid: () => string;
}): Workout {
  const { template, workout, now, uuid } = input;
  return { ...template, items: freshItems(workout.items, now, uuid), updatedAt: now };
}

// --- Fin de séance ---------------------------------------------------------------------------

/** Marque la séance comme terminée. Sans effet si elle l'est déjà. */
export function finishWorkout(workout: Workout, now: IsoDateTime): Workout {
  if (workout.endedAt) return workout;
  return { ...workout, endedAt: now, updatedAt: now };
}

/** Reprend une séance terminée. */
export function reopenWorkout(workout: Workout, now: IsoDateTime): Workout {
  if (!workout.endedAt) return workout;
  return { ...workout, endedAt: null, updatedAt: now };
}

// --- Libellé et date ---------------------------------------------------------------------------

/** Un jour `YYYY-MM-DD` qui existe au calendrier (pas de 31 février). */
export function isValidDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/**
 * Change le libellé et le jour de la séance. Un libellé vide retire le nom (l'écran retombe sur
 * son titre par défaut). Sans effet si rien ne change ou si la date n'existe pas.
 */
export function updateWorkoutInfo(
  workout: Workout,
  info: { name: string; date: string },
  now: IsoDateTime,
): Workout {
  const name = info.name.trim() || undefined;
  if (!isValidDate(info.date) || (name === workout.name && info.date === workout.date)) {
    return workout;
  }
  return { ...workout, name, date: info.date, updatedAt: now };
}
