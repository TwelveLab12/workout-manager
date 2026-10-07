import type { WorkoutIssue } from "@/domain/rules";
import type { IsoDateTime, Workout } from "@/domain/workout";

/**
 * Seul point d'accès de l'UI et du domaine aux séances stockées (ADR 0004). Les méthodes sont
 * asynchrones pour qu'une implémentation distante (Supabase, ADR 0007) puisse s'y substituer.
 */
export interface WorkoutRepository {
  /** La séance, ou `undefined` si elle n'existe pas ou a été supprimée. */
  get(id: string): Promise<Workout | undefined>;

  /** Les séances non supprimées, de la plus récente (`date`, puis `createdAt`) à la plus ancienne. */
  list(): Promise<Workout[]>;

  /** Crée ou remplace la séance. Refuse une séance qui viole les règles du domaine. */
  save(workout: Workout): Promise<void>;

  /** Suppression logique : la séance garde son `id`, `deletedAt` et `updatedAt` passent à `now`. */
  delete(id: string, now: IsoDateTime): Promise<void>;

  /**
   * Écrit la séance seulement si elle est plus récente (`updatedAt`) que celle déjà stockée, y
   * compris supprimée. Sert à l'import et, plus tard, à la synchro (last-write-wins).
   */
  saveIfNewer(workout: Workout): Promise<SaveIfNewerOutcome>;
}

export type SaveIfNewerOutcome = "added" | "updated" | "skipped";

/** Levée par `save` et `saveIfNewer` quand la séance n'est pas valide ; rien n'est écrit. */
export class InvalidWorkoutError extends Error {
  readonly issues: WorkoutIssue[];

  constructor(issues: WorkoutIssue[]) {
    super(`Séance invalide : ${issues.map((issue) => issue.code).join(", ")}`);
    this.name = "InvalidWorkoutError";
    this.issues = issues;
  }
}
