import {
  ClipboardList,
  Dumbbell,
  HardDriveDownload,
  History,
  ListChecks,
  UserRound,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  /** Libellé du menu **et** titre (h1) de la page : un seul texte pour une même destination (WCAG 3.2.4). */
  label: string;
  icon: LucideIcon;
}

/** Les pages de l'application, dans l'ordre du menu. */
export const NAV_ITEMS = {
  session: { href: "/", label: "Séance du jour", icon: Dumbbell },
  history: { href: "/historique", label: "Historique", icon: History },
  templates: { href: "/modeles", label: "Modèles", icon: ClipboardList },
  exercises: { href: "/exercices", label: "Exercices", icon: ListChecks },
  account: { href: "/compte", label: "Compte", icon: UserRound },
} as const satisfies Record<string, NavItem>;

/** Les destinations du menu, la sauvegarde étant une section de l'Historique et non une page. */
export const MENU_LINKS: readonly NavItem[] = [
  NAV_ITEMS.session,
  NAV_ITEMS.history,
  NAV_ITEMS.templates,
  NAV_ITEMS.exercises,
  NAV_ITEMS.account,
  { href: "/historique#sauvegarde-titre", label: "Sauvegarde", icon: HardDriveDownload },
];
