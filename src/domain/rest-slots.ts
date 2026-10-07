import type { ExerciseItem, WorkoutItem } from "./workout";

/** Un enchaînement de deux exercices consécutifs, là où une pause peut se placer. */
export interface RestSlot {
  /** Exercice après lequel la pause s'insère (argument de `insertRestAfter`). */
  afterId: string;
  before: ExerciseItem;
  after: ExerciseItem;
  /** Une pause occupe déjà cet enchaînement : il n'en reçoit pas une seconde. */
  taken: boolean;
}

/**
 * Les enchaînements de la séance, dans l'ordre. Une pause n'est valide qu'entre deux exercices
 * (ADR 0005) : c'est exactement la liste des couples d'exercices voisins, une pause éventuelle
 * placée entre eux marquant l'enchaînement comme occupé.
 */
export function restSlots(items: readonly WorkoutItem[]): RestSlot[] {
  const exercises = items.flatMap((item, index) =>
    item.type === "exercise" ? [{ item, index }] : [],
  );
  return exercises.slice(0, -1).map(({ item: before, index }, position) => {
    const next = exercises[position + 1];
    if (!next) throw new Error("enchaînement sans exercice suivant");
    return {
      afterId: before.id,
      before,
      after: next.item,
      taken: items[index + 1]?.type === "rest",
    };
  });
}
