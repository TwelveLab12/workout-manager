import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

// Vitest globals are off (see vitest.config.ts) so Testing Library can't auto-detect `afterEach`;
// unmount rendered components between tests ourselves to avoid duplicate DOM nodes across tests.
afterEach(() => {
  cleanup();
  // L'URL est un état d'écran (`?exercice=…`) : elle ne doit pas fuir d'un test à l'autre.
  if (typeof window !== "undefined") window.history.replaceState(null, "", "/");
});

// jsdom n'implémente pas `scrollIntoView` : sans ce stub, un défilement demandé par l'application
// (retour du plein écran, #106) lèverait une erreur non gérée. Les tests qui en ont besoin l'espionnent.
// Certains fichiers de test tournent sous Node, sans DOM : le stub n'y a pas lieu d'être.
if (typeof Element !== "undefined") Element.prototype.scrollIntoView = vi.fn();
