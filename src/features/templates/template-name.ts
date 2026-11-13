import type { Workout } from "@/domain/workout";

/**
 * Libellé d'une routine enregistrée sans nom. Le même sur sa carte, le titre de son écran et celui
 * de l'onglet : une même chose porte le même nom partout (WCAG 3.2.4, RGAA 8.6).
 */
export const UNNAMED_TEMPLATE = "Routine sans nom";

/** Nom affiché d'une routine : le sien, sinon le libellé commun. */
export function templateName(template: Pick<Workout, "name">): string {
  return template.name || UNNAMED_TEMPLATE;
}

/**
 * Titre de page d'une routine, sans le nom du site (RGAA 8.6). Sans nom, le libellé dit déjà que
 * c'est une routine : pas de « Routine : Routine sans nom ».
 */
export function templatePageTitle(template: Pick<Workout, "name">): string {
  return template.name ? `Routine : ${template.name}` : UNNAMED_TEMPLATE;
}
