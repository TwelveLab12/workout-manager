import type { Workout } from "@/domain/workout";
import { NAV_ITEMS } from "@/features/navigation/nav-items";
import { templatePageTitle, UNNAMED_TEMPLATE } from "@/features/templates/template-name";
import { formatLongDate } from "@/lib/format";

// Ce que l'en-tête dit de la séance affichée. `workoutId` est `null` pour la séance du jour.

/** Titre d'une séance sans libellé. */
export function sessionLabel(workoutId: string | null): string {
  return workoutId ? "Séance passée" : "Séance du jour";
}

/** Titre d'une séance ou d'une routine sans nom : le libellé de sa carte (WCAG 3.2.4). */
export function sessionFallbackTitle(isTemplate: boolean, workoutId: string | null): string {
  return isTemplate ? UNNAMED_TEMPLATE : sessionLabel(workoutId);
}

/**
 * Titre de l'onglet (RGAA 8.6) : propre à une routine ou à une séance passée. `null` pour la séance du
 * jour, qui garde celui du site.
 */
export function documentTitle(
  workout: Pick<Workout, "name" | "date" | "template">,
  workoutId: string | null,
): string | null {
  if (workout.template) return `${templatePageTitle(workout)} | Workout Manager`;
  if (workoutId) return `Séance du ${formatLongDate(workout.date)} | Workout Manager`;
  return null;
}

/** Retour à la liste d'où vient la séance ; aucun pour la séance du jour. */
export function backLink(
  isTemplate: boolean,
  workoutId: string | null,
): { href: string; label: string } | undefined {
  if (isTemplate) return { href: NAV_ITEMS.templates.href, label: NAV_ITEMS.templates.label };
  if (workoutId) return { href: NAV_ITEMS.history.href, label: NAV_ITEMS.history.label };
  return undefined;
}
