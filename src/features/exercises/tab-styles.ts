/**
 * Onglets de la page Exercices : cibles de 48 px et texte lisible. Le style par défaut du composant
 * généré grise le texte inactif en `foreground/60` (contraste insuffisant sur `muted`) : on le remplace
 * par un token mesuré, sans toucher au composant (RGAA 3.2).
 */
export const TAB_LIST = "h-14! w-full";
export const TAB_TRIGGER =
  "data-active:border-input min-h-12 text-base text-muted-foreground! data-active:text-foreground! data-active:font-semibold";

/**
 * Le panneau d'un onglet reçoit le focus (tabindex 0) quand on tabule depuis la liste d'onglets ; le
 * composant généré le met en `outline-none`, ce qui masquerait le focus (WCAG 2.4.7, RGAA 10.7). On
 * rétablit l'anneau opaque du projet, sans modifier le composant.
 */
export const TAB_PANEL =
  "focus-visible:outline-ring rounded-md focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-2";
