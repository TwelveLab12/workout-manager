import { cleanEquipment, parseEquipment } from "@/domain/equipment";
import {
  SETTINGS_ID,
  parseGlobalDefaults,
  parseLibraryExercise,
  type ExerciseDefaults,
  type LibraryExercise,
  type LibrarySettings,
} from "@/domain/exercise-library";
import type { WorkoutDatabase } from "@/lib/repositories/dexie-workout-repository";

const DEFAULTS_KEY = "exercise-defaults";
/** Dernière modification locale des réglages (défauts et matériel) : sert à la synchro (ADR 0035). */
const SETTINGS_UPDATED_KEY = "library-settings-updatedAt";

const listeners = new Set<() => void>();

/**
 * Prévient après chaque écriture locale de la bibliothèque ou des réglages : la synchro s'en sert pour
 * savoir qu'il y a peut-être quelque chose à envoyer. Les écritures venues du serveur ne préviennent pas.
 */
export function subscribeLibrary(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify(): void {
  for (const listener of listeners) listener();
}

/**
 * Toutes les lignes de la bibliothèque, supprimées comprises (elles masquent les exercices de
 * l'historique du même nom). Une ligne illisible est écartée : elle ne doit pas bloquer les autres.
 */
export async function listLibrary(db: WorkoutDatabase): Promise<LibraryExercise[]> {
  const rows = await db.exercises.toArray();
  return rows.flatMap((row) => parseLibraryExercise(row) ?? []);
}

export async function saveLibraryExercise(
  db: WorkoutDatabase,
  exercise: LibraryExercise,
): Promise<void> {
  await db.exercises.put(exercise);
  notify();
}

/** Suppression logique : la ligne reste, `deletedAt` et `updatedAt` passent à `now`. */
export async function removeLibraryExercise(
  db: WorkoutDatabase,
  id: string,
  now: string,
): Promise<void> {
  await db.transaction("rw", db.exercises, async () => {
    const row = await db.exercises.get(id);
    if (row) await db.exercises.put({ ...row, deletedAt: now, updatedAt: now });
  });
  notify();
}

/** Les réglages globaux ; les valeurs de l'application si rien n'est enregistré. */
export async function loadGlobalDefaults(db: WorkoutDatabase): Promise<ExerciseDefaults> {
  return parseGlobalDefaults((await db.preferences.get(DEFAULTS_KEY))?.value);
}

export async function saveGlobalDefaults(
  db: WorkoutDatabase,
  defaults: ExerciseDefaults,
): Promise<void> {
  await db.transaction("rw", db.preferences, async () => {
    await db.preferences.put({ key: DEFAULTS_KEY, value: defaults });
    await db.preferences.put({ key: SETTINGS_UPDATED_KEY, value: new Date().toISOString() });
  });
  notify();
}

const EQUIPMENT_KEY = "equipment";

/** Le matériel de l'utilisateur ; tout le matériel d'origine tant qu'il n'a rien choisi. */
export async function loadEquipment(db: WorkoutDatabase): Promise<string[]> {
  return parseEquipment((await db.preferences.get(EQUIPMENT_KEY))?.value);
}

export async function saveEquipment(db: WorkoutDatabase, equipment: string[]): Promise<void> {
  await db.transaction("rw", db.preferences, async () => {
    await db.preferences.put({ key: EQUIPMENT_KEY, value: cleanEquipment(equipment) });
    await db.preferences.put({ key: SETTINGS_UPDATED_KEY, value: new Date().toISOString() });
  });
  notify();
}

/** Les réglages tels que la synchro les échange ; `null` tant que rien n'a été réglé sur cet appareil. */
export async function readLibrarySettings(db: WorkoutDatabase): Promise<LibrarySettings | null> {
  const updatedAt = (await db.preferences.get(SETTINGS_UPDATED_KEY))?.value;
  if (typeof updatedAt !== "string" || Number.isNaN(Date.parse(updatedAt))) return null;
  return {
    id: SETTINGS_ID,
    defaults: await loadGlobalDefaults(db),
    equipment: await loadEquipment(db),
    createdAt: updatedAt,
    updatedAt,
    deletedAt: null,
  };
}

/** Écrit des réglages reçus du serveur, sans prévenir (ce n'est pas une modification locale). */
export async function writeLibrarySettings(
  db: WorkoutDatabase,
  settings: LibrarySettings,
): Promise<void> {
  await db.transaction("rw", db.preferences, async () => {
    await db.preferences.put({ key: DEFAULTS_KEY, value: settings.defaults });
    await db.preferences.put({ key: EQUIPMENT_KEY, value: settings.equipment });
    await db.preferences.put({ key: SETTINGS_UPDATED_KEY, value: settings.updatedAt });
  });
}
