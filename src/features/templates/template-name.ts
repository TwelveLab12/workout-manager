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

/** Un nom qui commence déjà par « Routine » (« Routine 3 », généré) : le titre ne le répète pas. */
const STARTS_WITH_ROUTINE = /^routine\b/i;

/**
 * Titre de page d'une routine, sans le nom du site (RGAA 8.6) : « Routine : Jambes A ». Sans nom,
 * ou avec un nom qui commence par « Routine », pas de « Routine : Routine… ».
 */
export function templatePageTitle(template: Pick<Workout, "name">): string {
  const name = templateName(template);
  return STARTS_WITH_ROUTINE.test(name) ? name : `Routine : ${name}`;
}

/**
 * Nom proposé à une nouvelle routine (ADR 0045) : « Routine N », N étant le nombre de routines
 * enregistrées plus un. Après une suppression, ce nombre peut retomber sur un nom existant : N monte
 * alors jusqu'au premier nom libre, pour que deux routines ne se confondent pas. Les séances et les
 * routines supprimées (absentes de `list()`) ne comptent pas.
 */
export function nextTemplateName(workouts: readonly Pick<Workout, "name" | "template">[]): string {
  const templates = workouts.filter((workout) => workout.template);
  const taken = takenNames(templates);
  let n = templates.length + 1;
  while (taken.has(`routine ${n}`)) n++;
  return `Routine ${n}`;
}

/** Longueur maximale d'un nom de routine, celle du champ « Nom de la routine ». */
export const TEMPLATE_NAME_MAX_LENGTH = 60;

/**
 * Nom proposé à une variante d'une routine (ADR 0047) : « Push (variante) », puis
 * « Push (variante 2) »… jusqu'au premier nom libre, pour que deux routines ne se confondent pas.
 * Le nom d'origine est raccourci pour que le tout tienne dans le champ. Une routine d'origine sans
 * nom donne « Routine N », comme une routine neuve.
 */
export function nextVariantName(
  origin: Pick<Workout, "name">,
  workouts: readonly Pick<Workout, "name" | "template">[],
): string {
  const base = origin.name?.trim();
  if (!base) return nextTemplateName(workouts);
  const taken = takenNames(workouts.filter((workout) => workout.template));
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? " (variante)" : ` (variante ${n})`;
    const name = `${base.slice(0, TEMPLATE_NAME_MAX_LENGTH - suffix.length).trimEnd()}${suffix}`;
    if (!taken.has(normalizedName(name))) return name;
  }
}

/** Comparaison des noms : sans casse ni espaces autour (ADR 0045). */
function normalizedName(name: string | undefined): string | undefined {
  return name?.trim().toLocaleLowerCase("fr");
}

function takenNames(templates: readonly Pick<Workout, "name">[]): Set<string | undefined> {
  return new Set(templates.map((template) => normalizedName(template.name)));
}
