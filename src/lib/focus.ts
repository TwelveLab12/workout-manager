/**
 * Pose le focus sur un élément dès qu'il peut le recevoir. Un dialogue qui vient de se fermer (le menu)
 * garde un instant son piège à focus : un seul essai serait repris par lui, on réessaie à chaque
 * image, une demi-seconde au plus, jusqu'à ce que plus aucun dialogue ne soit ouvert. Les essais
 * épuisés (appareil lent), on pose le focus malgré tout plutôt que de le perdre.
 */
export function focusWhenReady(find: () => HTMLElement | null, frames = 30) {
  requestAnimationFrame(() => {
    const element = find();
    const free = !element?.closest("[inert]") && !document.querySelector('[role="dialog"]');
    if (element && (free || frames === 0)) {
      element.focus();
      if (document.activeElement === element) return;
    }
    if (frames > 0) focusWhenReady(find, frames - 1);
  });
}

/** Le repère `data-focus` de l'écran de séance. */
export const byFocusKey = (key: string) => () =>
  document.querySelector<HTMLElement>(`[data-focus="${key}"]`);

/** Le premier de ces repères qui est dans la page et peut recevoir le focus. */
export function findFocusTarget(keys: readonly string[]): HTMLElement | null {
  for (const key of keys) {
    const element = byFocusKey(key)();
    if (element && !(element instanceof HTMLButtonElement && element.disabled)) return element;
  }
  return null;
}
