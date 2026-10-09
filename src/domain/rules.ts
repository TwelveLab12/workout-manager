import type { WorkoutItem, WorkoutSet } from "./workout";

export type WorkoutIssue =
  /** Une pause ne peut pas ouvrir la séance. */
  | { code: "rest-first"; itemId: string }
  /** Une pause ne peut pas la clore. */
  | { code: "rest-last"; itemId: string }
  /** Deux pauses ne peuvent pas se suivre. */
  | { code: "rest-consecutive"; itemId: string }
  | { code: "rest-duration"; itemId: string }
  | { code: "set-invalid"; itemId: string; setId: string }
  | { code: "item-not-found"; itemId: string }
  | { code: "set-not-found"; itemId: string; setId: string };

/** Une séance terminée est verrouillée : il faut la reprendre avant de modifier son contenu. */
export type LockIssue = { code: "workout-ended" };

export function isSetValid(set: WorkoutSet): boolean {
  return (
    Number.isInteger(set.reps) &&
    set.reps >= 0 &&
    Number.isFinite(set.weight) &&
    set.weight >= 0 &&
    (set.multiplier === 1 || set.multiplier === 2) &&
    (set.restSec === undefined || (Number.isInteger(set.restSec) && set.restSec >= 0)) &&
    (set.label === undefined || set.label.trim().length > 0) &&
    (set.cablePositions === undefined ||
      (set.cablePositions.length >= 1 &&
        set.cablePositions.length <= 2 &&
        set.cablePositions.every((position) => Number.isInteger(position) && position >= 1)))
  );
}

/**
 * Règle de l'ADR 0005 : une pause n'est valide qu'entre deux exercices (jamais première,
 * dernière ni consécutive à une autre pause). Vérifie aussi les durées et les séries.
 * Une liste vide, ou sans pause, est valide.
 */
export function validateItems(items: readonly WorkoutItem[]): WorkoutIssue[] {
  const issues: WorkoutIssue[] = [];
  items.forEach((item, index) => {
    if (item.type === "rest") {
      if (index === 0) issues.push({ code: "rest-first", itemId: item.id });
      if (index === items.length - 1) issues.push({ code: "rest-last", itemId: item.id });
      if (items[index - 1]?.type === "rest") {
        issues.push({ code: "rest-consecutive", itemId: item.id });
      }
      if (!Number.isInteger(item.durationSec) || item.durationSec <= 0) {
        issues.push({ code: "rest-duration", itemId: item.id });
      }
      return;
    }
    for (const set of item.sets) {
      if (!isSetValid(set)) issues.push({ code: "set-invalid", itemId: item.id, setId: set.id });
    }
  });
  return issues;
}
