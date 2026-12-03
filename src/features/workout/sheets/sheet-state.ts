import type { IsoDateTime, ExerciseRef, Workout, WorkoutSet } from "@/domain/workout";
import type { Change } from "../use-workout-session";

/** La feuille ouverte sur la séance. */
export type SheetState =
  | SetSheetState
  | ExerciseSheetState
  | { kind: "rest"; restId: string | null }
  | { kind: "edit-session" }
  /** `defaultName` : nom proposé, le libellé de la séance ou celui d'une routine neuve. */
  | { kind: "save-template"; defaultName: string }
  /** Variante de la routine d'origine (ADR 0047) : `defaultName`, « <routine> (variante) ». */
  | { kind: "save-variant"; defaultName: string }
  /**
   * Mise à jour de la routine d'origine depuis la séance (ADR 0047) : la routine telle qu'elle était
   * à l'ouverture (identifiant, nom affiché, résumé).
   */
  | { kind: "update-template"; templateId: string; name: string; before: string };

/** Les feuilles d'une série. */
export type SetSheetState =
  | { kind: "add-set"; exerciseId: string }
  | { kind: "set-rest"; exerciseId: string; setId: string }
  | { kind: "set-variant"; exerciseId: string; setId: string };

/** Les feuilles d'un exercice. */
export type ExerciseSheetState =
  | { kind: "edit-exercise"; exerciseId: string }
  | { kind: "add-exercise" }
  /** Création, ou variante d'un exercice du catalogue (`variantOf`) avec ses réglages préremplis. */
  | {
      kind: "new-exercise";
      initial: ExerciseRef;
      variantOf?: boolean;
      doubled?: boolean;
      firstSet?: Partial<WorkoutSet>;
    };

/** La séance et de quoi la changer : ce que reçoivent les feuilles et les commandes. */
export interface EditableSession {
  workout: Workout;
  apply: (change: Change, undoMessage?: string) => void;
  now: () => IsoDateTime;
}
