import { ArrowUpDown, ClipboardCopy, ClipboardPen, ClipboardPlus } from "lucide-react";
import type { WorkoutItem } from "@/domain/workout";
import type { MenuAction } from "@/features/navigation/app-menu";

/** Au moins deux exercices, ou un exercice de deux séries : sinon il n'y a rien à ordonner. */
export function canReorder(items: readonly WorkoutItem[]): boolean {
  const exercises = items.filter((item) => item.type === "exercise");
  return exercises.length > 1 || exercises.some((exercise) => exercise.sets.length > 1);
}

export type SessionCommand = "reorder" | "update-template" | "save-variant" | "save-template";

/** Une action du menu, que l'écran relie à sa commande. */
export type SessionMenuItem = Omit<MenuAction, "onSelect"> & { command: SessionCommand };

interface SessionMenuState {
  items: readonly WorkoutItem[];
  isTemplate: boolean;
  ended: boolean;
  reordering: boolean;
  /** La séance vient d'une routine qui existe toujours. */
  hasOrigin: boolean;
}

/** Les actions de la séance dans le menu de l'application : rares, donc pas de bouton permanent. */
export function sessionMenu({
  items,
  isTemplate,
  ended,
  reordering,
  hasOrigin,
}: SessionMenuState): SessionMenuItem[] {
  const menu: SessionMenuItem[] = [];
  if (!ended && !reordering && canReorder(items)) {
    menu.push({ command: "reorder", label: "Réorganiser", icon: ArrowUpDown });
  }
  // Rien à enregistrer d'une routine (elle l'est déjà) ni d'une séance vide.
  if (isTemplate || items.length === 0) return menu;
  // Séance démarrée d'une routine toujours là : la mettre à jour ou en faire une variante (ADR 0047).
  // Sinon, en faire une routine.
  if (hasOrigin) {
    menu.push(
      { command: "update-template", label: "Mettre à jour la routine", icon: ClipboardPen },
      { command: "save-variant", label: "Enregistrer comme variante", icon: ClipboardCopy },
    );
  } else {
    menu.push({
      command: "save-template",
      label: "Enregistrer comme routine",
      icon: ClipboardPlus,
    });
  }
  return menu;
}
