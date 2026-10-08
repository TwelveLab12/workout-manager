import type { ExerciseItem, RestItem, Workout, WorkoutItem, WorkoutSet } from "@/domain/workout";

// Conversion de l'export de l'ancienne application (`workout-manager-v3`) vers le modèle actuel
// (ADR 0005), pour disposer de données de démo réalistes. Les formats diffèrent :
//  - l'ancien export a deux tables à plat ; une ligne de `workout_exercises` est **une série** et
//    les séries d'un même exercice sont les lignes consécutives de même libellé ;
//  - la pause appartenait à l'exercice (`rest`) : elle devient un `RestItem` entre deux exercices ;
//  - la date n'existe que dans le libellé de la séance (`jj/m/aaaa`).
// Les champs sans équivalent (`counter`, `isEdited`, `current`) sont abandonnés.

interface LegacyWorkout {
  id: number;
  label: string;
  description: string;
  storedAt: string;
}

interface LegacyRow {
  id: number;
  workoutId: number;
  label: string;
  description?: string;
  reps: string | number;
  weight: string | number;
  rest: string | number;
  equipment?: string;
  doubleReps?: boolean;
  doubleWeight?: boolean;
  cablePosition?: string | number;
}

export interface LegacyExport {
  app: string;
  tables: { workouts: LegacyWorkout[]; workout_exercises: LegacyRow[] };
}

export interface ConversionReport {
  workouts: Workout[];
  /** Séances ignorées, avec la raison : rien n'est écarté en silence. */
  skipped: string[];
}

/** `makeId` doit être déterministe pour que réimporter le même export ne crée pas de doublons. */
export function convertLegacyExport(
  legacy: LegacyExport,
  makeId: (key: string) => string,
): ConversionReport {
  const rowsByWorkout = new Map<number, LegacyRow[]>();
  for (const row of [...legacy.tables.workout_exercises].sort((a, b) => a.id - b.id)) {
    const rows = rowsByWorkout.get(row.workoutId) ?? [];
    rows.push(row);
    rowsByWorkout.set(row.workoutId, rows);
  }

  const workouts: Workout[] = [];
  const skipped: string[] = [];
  for (const old of legacy.tables.workouts) {
    const date = parseLegacyDate(old.label);
    const rows = rowsByWorkout.get(old.id) ?? [];
    if (!date) {
      skipped.push(`Séance ${old.id} : date illisible (« ${old.label} »).`);
      continue;
    }
    if (rows.length === 0) {
      skipped.push(`Séance ${old.id} (${date}) : aucun exercice.`);
      continue;
    }
    const name = old.description.trim();
    workouts.push({
      id: makeId(`workout:${old.id}`),
      createdAt: old.storedAt,
      updatedAt: old.storedAt,
      deletedAt: null,
      date,
      endedAt: old.storedAt,
      ...(name ? { name } : {}),
      items: convertItems(old, rows, makeId),
    });
  }
  return { workouts, skipped };
}

function convertItems(
  old: LegacyWorkout,
  rows: LegacyRow[],
  makeId: (key: string) => string,
): WorkoutItem[] {
  const groups: LegacyRow[][] = [];
  for (const row of rows) {
    const group = groups[groups.length - 1];
    if (group && normalize(group[0]?.label) === normalize(row.label)) group.push(row);
    else groups.push([row]);
  }

  const syncable = { createdAt: old.storedAt, updatedAt: old.storedAt, deletedAt: null };
  const items: WorkoutItem[] = [];
  groups.forEach((group, index) => {
    const first = group[0];
    const last = group[group.length - 1];
    if (!first || !last) return;
    const equipment = first.equipment?.trim();
    const description = first.description?.trim();
    // Le cran était noté à chaque série ; l'exercice garde le premier renseigné.
    const cablePosition = group
      .map((row) => Math.round(toNumber(row.cablePosition ?? 0)))
      .find((position) => position > 0);
    const exercise: ExerciseItem = {
      id: makeId(`item:${first.id}`),
      type: "exercise",
      ...syncable,
      exercise: {
        // Un libellé vide existe dans l'ancien export : une série sans nom reste une série.
        name: first.label.trim() || "Exercice",
        ...(equipment && equipment !== "-" ? { equipment } : {}),
        ...(description ? { description } : {}),
        ...(group.some((row) => row.doubleReps) ? { unilateral: true } : {}),
        ...(cablePosition ? { cablePositions: [cablePosition] } : {}),
      },
      sets: group.map((row): WorkoutSet => ({
        id: makeId(`set:${row.id}`),
        reps: Math.round(toNumber(row.reps)),
        weight: toNumber(row.weight),
        unit: "kg",
        multiplier: row.doubleWeight ? 2 : 1,
        done: true,
      })),
    };
    items.push(exercise);

    // La pause de l'ancien modèle suivait la dernière série ; elle n'a de sens qu'entre deux
    // exercices (ADR 0005), donc celle du dernier exercice est abandonnée.
    const durationSec = legacyRestSeconds(last.rest);
    if (index < groups.length - 1 && durationSec > 0) {
      const rest: RestItem = {
        id: makeId(`rest:${last.id}`),
        type: "rest",
        ...syncable,
        durationSec,
      };
      items.push(rest);
    }
  });
  return items;
}

function normalize(label: string | undefined): string {
  return (label ?? "").trim().toLowerCase();
}

function toNumber(value: string | number): number {
  const n = typeof value === "number" ? value : Number.parseFloat(value.replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/**
 * Les pauses sont presque toutes en secondes (entier), mais quelques-unes saisies en texte
 * (`"2"`, `"1.5"`) sont des minutes.
 */
function legacyRestSeconds(rest: string | number): number {
  const value = toNumber(rest);
  return Math.round(typeof rest === "string" ? value * 60 : value);
}

/** `14/9/2024` → `2024-09-14` ; `null` si le libellé n'est pas une date valide. */
export function parseLegacyDate(label: string): string | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(label.trim());
  if (!match) return null;
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}
