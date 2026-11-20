import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PRECACHED_PAGES } from "./precached-pages";

const APP_DIR = path.resolve("src/app");

/**
 * Les adresses des pages de l'App Router, lues dans `src/app`. Un groupe `(nom)` ou un emplacement
 * `@nom` n'apparaît pas dans l'adresse ; un dossier privé `_nom` n'est pas une route. Une page
 * dynamique (`[id]`) garde son segment : aucune entrée du précache ne peut la couvrir, le test le dit.
 */
function appPages(): string[] {
  return fs
    .readdirSync(APP_DIR, { recursive: true, encoding: "utf8" })
    .map((file) => file.split(path.sep))
    .filter((parts) => /^page\.(tsx|ts|jsx|js)$/.test(parts.at(-1) ?? ""))
    .filter((parts) => !parts.some((part) => part.startsWith("_")))
    .map(
      (parts) =>
        "/" +
        parts
          .slice(0, -1)
          .filter((part) => !/^\(.*\)$/.test(part) && !part.startsWith("@"))
          .join("/"),
    );
}

describe("pages précachées par le service worker", () => {
  // #165 : la page Réglages manquait au précache et s'ouvrait hors ligne sur la séance du jour.
  it("couvrent chaque page de l'application, et rien d'autre", () => {
    expect([...PRECACHED_PAGES].sort()).toEqual(appPages().sort());
  });
});
