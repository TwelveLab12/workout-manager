import { useMemo, useSyncExternalStore } from "react";

// État d'écran porté par l'URL (`?exercice=…`), lu et écrit avec l'API History native, que Next.js
// synchronise avec son routeur. Le bouton Retour du système ferme alors ce que l'URL ouvrait.
// Pas de `useSearchParams` : il demande une frontière `Suspense` et un contexte de routeur, absent
// des tests de composants.

const EVENT = "urlsearchchange";

function subscribe(callback: () => void) {
  window.addEventListener("popstate", callback);
  window.addEventListener(EVENT, callback);
  return () => {
    window.removeEventListener("popstate", callback);
    window.removeEventListener(EVENT, callback);
  };
}

/** Les paramètres de l'URL courante ; vides au rendu serveur (le HTML statique n'en a pas). */
export function useUrlSearch(): URLSearchParams {
  const search = useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => "",
  );
  return useMemo(() => new URLSearchParams(search), [search]);
}

/**
 * Change des paramètres de l'URL (`null` en retire un). `push` crée une entrée d'historique (ouvrir
 * un éditeur), `replace` non (changer d'onglet).
 */
export function updateUrlSearch(patch: Record<string, string | null>, mode: "push" | "replace") {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  window.history[mode === "push" ? "pushState" : "replaceState"](null, "", url);
  window.dispatchEvent(new Event(EVENT));
}
