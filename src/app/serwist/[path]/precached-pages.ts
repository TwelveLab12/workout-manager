import { MENU_LINKS } from "@/features/navigation/nav-items";

/**
 * Les pages que le service worker précache, pour qu'elles s'ouvrent hors ligne sans avoir été
 * visitées (ADR 0008, 0009). Déduites du menu, qui compte une entrée par page (ADR 0042) : une page
 * ajoutée au menu est précachée sans y penser. Une page hors du menu ferait échouer
 * `precached-pages.test.ts`.
 */
export const PRECACHED_PAGES: readonly string[] = MENU_LINKS.map((link) => link.href);
