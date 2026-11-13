import {
  ClipboardList,
  Dumbbell,
  History,
  ListChecks,
  Settings,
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
  // Les routines sont les « modèles » de l'ADR 0027 (`template` dans le code), ADR 0044.
  templates: { href: "/routines", label: "Routines", icon: ClipboardList },
  exercises: { href: "/exercices", label: "Exercices", icon: ListChecks },
  settings: { href: "/reglages", label: "Réglages", icon: Settings },
} as const satisfies Record<string, NavItem>;

/**
 * Les destinations du menu : une entrée par page, jamais une section d'une page (ADR 0042). Une
 * section n'a pas d'état actif juste ; elle s'atteint par le sommaire de sa page.
 */
export const MENU_LINKS: readonly NavItem[] = Object.values(NAV_ITEMS);
