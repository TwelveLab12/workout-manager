import { z } from "zod";
import { validateItems, type WorkoutIssue } from "@/domain/rules";
import type { IsoDateTime, Workout } from "@/domain/workout";
import type { SaveIfNewerOutcome, WorkoutRepository } from "@/lib/repositories/workout-repository";

// Sauvegarde JSON de toutes les séances (ADR 0004) : seule copie de secours tant que la synchro
// n'existe pas. Le fichier est une entrée non fiable : tout est validé avant d'écrire quoi que ce
// soit.

export const BACKUP_APP = "workout-manager";
export const BACKUP_SCHEMA_VERSION = 1;

const id = z.uuid();
const iso = z.iso.datetime();
const syncable = { id, createdAt: iso, updatedAt: iso, deletedAt: iso.nullable() };

// `.loose()` partout : un document écrit par une version plus récente de l'application garde ses
// champs inconnus à la lecture. Les retirer abîmerait la copie locale (un modèle redeviendrait une
// séance) et serait renvoyé tel quel au serveur à la prochaine écriture.
const setSchema = z.looseObject({
  id,
  reps: z.number().int().min(0),
  weight: z.number().min(0),
  unit: z.enum(["kg", "lb"]),
  multiplier: z.union([z.literal(1), z.literal(2)]),
  done: z.boolean(),
  restSec: z.number().int().min(0).optional(),
  label: z.string().min(1).optional(),
  cablePositions: z.array(z.number().int().positive()).min(1).max(2).optional(),
});

const itemSchema = z.discriminatedUnion("type", [
  z.looseObject({
    type: z.literal("exercise"),
    ...syncable,
    exercise: z.looseObject({
      name: z.string().min(1),
      equipment: z.string().optional(),
      description: z.string().optional(),
      weightStep: z.number().positive().optional(),
      restSec: z.number().int().positive().optional(),
      unilateral: z.boolean().optional(),
      cablePositions: z.array(z.number().int().positive()).min(1).max(2).optional(),
      cableMax: z.number().int().positive().optional(),
    }),
    sets: z.array(setSchema),
  }),
  z.looseObject({
    type: z.literal("rest"),
    ...syncable,
    durationSec: z.number().int().positive(),
  }),
]);

// `satisfies` fait échouer la compilation si le schéma dérive du type du domaine.
const workoutSchema = z.looseObject({
  ...syncable,
  date: z.iso.date(),
  endedAt: iso.nullable().optional(),
  name: z.string().optional(),
  notes: z.string().optional(),
  template: z.literal(true).optional(),
  items: z.array(itemSchema),
}) satisfies z.ZodType<Workout>;

const backupSchema = z.object({
  app: z.literal(BACKUP_APP),
  schemaVersion: z.number().int(),
  exportedAt: iso,
  workouts: z.array(z.unknown()),
});

export type ParseWorkoutResult = { ok: true; workout: Workout } | { ok: false; errors: string[] };

/**
 * Valide un document de séance reçu d'ailleurs (fichier, serveur) : même forme, mêmes règles du
 * domaine. Le serveur n'est pas plus fiable qu'un fichier : un document qui ne passe pas est écarté.
 */
export function parseWorkoutDocument(raw: unknown): ParseWorkoutResult {
  const parsed = workoutSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => `${formatPath(issue.path)} : ${issue.message}`),
    };
  }
  const issues = validateItems(parsed.data.items);
  if (issues.length > 0) {
    return {
      ok: false,
      errors: issues.map((issue) => `${ISSUE_MESSAGES[issue.code]} (élément ${issue.itemId})`),
    };
  }
  return { ok: true, workout: parsed.data };
}

export function exportBackup(workouts: Workout[], now: IsoDateTime): string {
  return JSON.stringify(
    { app: BACKUP_APP, schemaVersion: BACKUP_SCHEMA_VERSION, exportedAt: now, workouts },
    null,
    2,
  );
}

export type ParseBackupResult = { ok: true; workouts: Workout[] } | { ok: false; errors: string[] };

const ISSUE_MESSAGES: Record<WorkoutIssue["code"], string> = {
  "rest-first": "une pause ne peut pas ouvrir la séance",
  "rest-last": "une pause ne peut pas clore la séance",
  "rest-consecutive": "deux pauses ne peuvent pas se suivre",
  "rest-duration": "durée de pause invalide",
  "set-invalid": "série invalide",
  "item-not-found": "élément introuvable",
  "set-not-found": "série introuvable",
};

function formatPath(path: PropertyKey[]): string {
  return path.map(String).join(".");
}

/** Lit et valide une sauvegarde. Un seul défaut rejette tout le fichier : pas d'import partiel. */
export function parseBackup(json: string): ParseBackupResult {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { ok: false, errors: ["Le fichier n'est pas un JSON valide."] };
  }

  const envelope = backupSchema.safeParse(data);
  if (!envelope.success) {
    return {
      ok: false,
      errors: ["Ce fichier n'est pas une sauvegarde de Workout Manager."],
    };
  }
  if (envelope.data.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      errors: [
        `Version de sauvegarde non prise en charge (${envelope.data.schemaVersion}, attendue : ${BACKUP_SCHEMA_VERSION}).`,
      ],
    };
  }

  const errors: string[] = [];
  const workouts: Workout[] = [];
  envelope.data.workouts.forEach((raw, index) => {
    const parsed = workoutSchema.safeParse(raw);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push(`Séance ${index + 1}, ${formatPath(issue.path)} : ${issue.message}`);
      }
      return;
    }
    for (const issue of validateItems(parsed.data.items)) {
      errors.push(`Séance ${index + 1} : ${ISSUE_MESSAGES[issue.code]} (élément ${issue.itemId}).`);
    }
    workouts.push(parsed.data);
  });

  return errors.length > 0 ? { ok: false, errors } : { ok: true, workouts };
}

export type ImportSummary = Record<SaveIfNewerOutcome, number>;

/** Importe des séances déjà validées : une séance déjà présente n'est remplacée que si plus récente. */
export async function importWorkouts(
  repository: WorkoutRepository,
  workouts: Workout[],
): Promise<ImportSummary> {
  const summary: ImportSummary = { added: 0, updated: 0, skipped: 0 };
  for (const workout of workouts) {
    summary[await repository.saveIfNewer(workout)] += 1;
  }
  return summary;
}
