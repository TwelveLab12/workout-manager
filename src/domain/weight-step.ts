import type { WorkoutSet } from "./workout";

// Le pas du poids (boutons − / +) a disparu avec la saisie au clavier (ADR 0046) : un `weightStep`
// resté dans une ancienne séance, sauvegarde ou bibliothèque est ignoré.

/** Charge totale d'une série : le poids par élément multiplié par le nombre d'éléments chargés. */
export function totalWeight(set: Pick<WorkoutSet, "weight" | "multiplier">): number {
  return Math.round(set.weight * set.multiplier * 1000) / 1000;
}
