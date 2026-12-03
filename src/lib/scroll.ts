import { scrollBehavior } from "./motion";

/** Descend en bas de la page, une fois affiché ce qui vient d'y être ajouté. */
export function scrollToPageEnd() {
  const behavior = scrollBehavior();
  requestAnimationFrame(() => window.scrollTo({ top: document.body.scrollHeight, behavior }));
}

/**
 * Le retour de focus d'un dialogue ne fait pas défiler la page (le focus se pose sans défilement,
 * puis le verrou de défilement du dialogue se relâche) : on amène l'élément à l'écran une fois le
 * dialogue refermé. Doux seulement sans `prefers-reduced-motion: reduce`.
 */
export function revealAfterClose(element: HTMLElement) {
  const behavior = scrollBehavior();
  window.setTimeout(() => element.scrollIntoView({ block: "center", behavior }), 0);
}
