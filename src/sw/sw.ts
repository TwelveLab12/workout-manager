/// <reference lib="esnext" />
/// <reference lib="webworker" />
import { defaultCache } from "@serwist/turbopack/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { Serwist } from "serwist";

// Service worker de l'application (ADR 0009). Compilé par `src/app/serwist/[path]/route.ts`, qui
// y injecte la liste des fichiers à précacher. Typé à part (`tsconfig.sw.json`) : les types du
// contexte worker entrent en conflit avec ceux du DOM dans le projet principal.

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  // Une séance se lit par `/?seance=<id>` : c'est la même page précachée que `/`.
  precacheOptions: { ignoreURLParametersMatching: [/^seance$/] },
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: defaultCache,
  // Une page inconnue hors ligne retombe sur l'application, qui affiche sa propre page « introuvable ».
  fallbacks: {
    entries: [{ url: "/", matcher: ({ request }) => request.destination === "document" }],
  },
});

serwist.addEventListeners();
