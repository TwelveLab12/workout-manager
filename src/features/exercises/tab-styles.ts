/**
 * Onglets de la page Exercices : cibles de 48 px et texte lisible. Le style par défaut du composant
 * généré grise le texte inactif en `foreground/60` (contraste insuffisant sur `muted`) : on le remplace
 * par un token mesuré, sans toucher au composant (RGAA 3.2).
 */
export const TAB_LIST = "h-14! w-full";
export const TAB_TRIGGER =
  "data-active:border-input min-h-12 text-base text-muted-foreground! data-active:text-foreground! data-active:font-semibold";
