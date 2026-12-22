/**
 * L'aspect d'un bouton à icône `aria-disabled`, qui peut garder le focus : son fond et son icône
 * pâlissent, pas le bouton lui-même, dont l'opacité affaiblirait aussi l'anneau de focus (WCAG
 * 1.4.11). Le contraste élevé de Windows remplace les couleurs, d'où `GrayText`. Chaque bouton pâlit
 * en plus sa propre bordure.
 */
export const INERT_LOOK =
  "not-aria-disabled:hover:bg-secondary aria-disabled:bg-card/50 aria-disabled:[&>svg]:opacity-50 forced-colors:aria-disabled:border-[GrayText] forced-colors:aria-disabled:text-[GrayText] forced-colors:aria-disabled:[&>svg]:opacity-100";
