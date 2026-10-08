/** Une machine à poulie a 1 ou 2 poulies, chacune réglée sur un cran à partir de 1. */
export const MAX_PULLEYS = 2;

/** Cran suivant ou précédent ; `max` (nombre de crans de la machine) est facultatif. */
export function stepCablePosition(
  position: number | undefined,
  direction: -1 | 1,
  max?: number,
): number | undefined {
  if (position === undefined) return direction === 1 ? 1 : undefined;
  const next = position + direction;
  if (next < 1) return position;
  return max !== undefined ? Math.min(next, Math.max(max, 1)) : next;
}

/** `7` ou `7 et 9` ; chaîne vide sans réglage. */
export function formatCablePositions(positions: readonly number[] | undefined): string {
  return positions?.join(" et ") ?? "";
}
