// Modèle de la séance (ADR 0005). Types purs, sérialisables en JSON : aucune classe, aucune
// dépendance au stockage ni à React.

/** Date-heure ISO 8601 (`2026-10-07T14:32:44.000Z`). */
export type IsoDateTime = string;

/** Champs communs à toute entité synchronisable (ADR 0004). `id` est un UUID généré côté client. */
export interface Syncable {
  id: string;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  deletedAt: IsoDateTime | null;
}

export type WeightUnit = "kg" | "lb";

export interface WorkoutSet {
  id: string;
  reps: number;
  weight: number;
  unit: WeightUnit;
  /**
   * Nombre d'éléments chargés (haltères, poulies) : `weight` est le poids **par élément**, la
   * charge totale en est le produit (`totalWeight`).
   */
  multiplier: 1 | 2;
  done: boolean;
  /**
   * Pause (s) après cette série, qui l'emporte sur celle de l'exercice (ADR 0014). `0` : la série
   * s'enchaîne sans pause avec la suivante (dropset, ADR 0024).
   */
  restSec?: number;
  /** Variante propre à la série (« Haltères alternés ») ; absent = celle de l'exercice (ADR 0024). */
  label?: string;
  /** Réglage de poulie propre à la série, qui l'emporte sur celui de l'exercice (ADR 0024). */
  cablePositions?: number[];
}

export interface ExerciseRef {
  name: string;
  equipment?: string;
  description?: string;
  /** Pause (s) entre deux séries de l'exercice ; absent = pas de chrono automatique (ADR 0014). */
  restSec?: number;
  /** Exercice fait d'un côté puis de l'autre : chaque série compte pour deux (ADR 0016). */
  unilateral?: boolean;
  /** Cran de chaque poulie (1 ou 2), à partir de 1 ; réglage de la machine, pas de la série (ADR 0017). */
  cablePositions?: number[];
}

export interface ExerciseItem extends Syncable {
  type: "exercise";
  exercise: ExerciseRef;
  sets: WorkoutSet[];
}

export interface RestItem extends Syncable {
  type: "rest";
  durationSec: number;
}

/** Élément d'une séance. Les groupes (superset, dropset) s'ajouteront comme nouveau `type`. */
export type WorkoutItem = ExerciseItem | RestItem;

export interface Workout extends Syncable {
  /** Jour de la séance, `YYYY-MM-DD`. */
  date: string;
  /** Instant où la séance a été terminée ; absent ou `null` tant qu'elle est en cours. */
  endedAt?: IsoDateTime | null;
  name?: string;
  notes?: string;
  /**
   * Modèle de séance (ADR 0027) : même structure qu'une séance, sans état d'exécution (séries
   * jamais validées, jamais terminé). Il sert à initialiser des séances et n'apparaît ni dans
   * l'historique ni comme séance du jour.
   */
  template?: true;
  /**
   * Routine d'origine d'une séance démarrée depuis elle (ADR 0047) : la séance peut la mettre à
   * jour ou en enregistrer une variante. Absent sur une routine, sur une séance libre et sur une
   * séance démarrée avant ce lien.
   */
  templateId?: string;
  /** Liste ordonnée. Un élément supprimé est retiré de la liste. */
  items: WorkoutItem[];
}
