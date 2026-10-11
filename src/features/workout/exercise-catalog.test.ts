import { describe, expect, it } from "vitest";
import { createLibraryExercise } from "@/domain/exercise-library";
import { createExercise, createRest, createSet, createWorkout } from "@/domain/operations";
import type { Workout, WorkoutItem } from "@/domain/workout";
import {
  buildCatalog,
  MAX_SUGGESTIONS,
  mergeCatalog,
  normalize,
  searchCatalog,
  splitEntry,
} from "./exercise-catalog";

const T = "2026-10-07T12:00:00.000Z";
const ex = (name: string, equipment?: string, description?: string) =>
  createExercise({ id: crypto.randomUUID(), now: T, exercise: { name, equipment, description } });
const workout = (date: string, items: WorkoutItem[], createdAt = T): Workout => ({
  ...createWorkout({ id: crypto.randomUUID(), date, now: createdAt }),
  createdAt,
  items,
});

describe("normalize", () => {
  it("ignore la casse, les accents et les espaces de bord", () => {
    expect(normalize("  Soulevé de TERRE ")).toBe("souleve de terre");
  });
});

describe("buildCatalog", () => {
  it("est vide sans séance", () => {
    expect(buildCatalog([])).toEqual([]);
  });

  it("met le plus récent d'abord, d'une séance à l'autre et dans une séance", () => {
    const old = workout("2026-10-01", [ex("Squat"), ex("Dips")]);
    const recent = workout("2026-10-07", [ex("Tractions"), ex("Curl")]);
    expect(buildCatalog([old, recent]).map((e) => e.name)).toEqual([
      "Curl",
      "Tractions",
      "Dips",
      "Squat",
    ]);
  });

  it("ne garde qu'un exercice par nom, avec l'équipement de la dernière fois", () => {
    const old = workout("2026-10-01", [ex("Squat", "Barre")]);
    const recent = workout("2026-10-07", [ex("squat", "Machine", "Smith")]);
    expect(buildCatalog([old, recent])).toEqual([
      { name: "squat", equipment: "Machine", description: "Smith" },
    ]);
  });

  it("ignore les modèles : rien n'y a été fait", () => {
    const model: Workout = { ...workout("2026-10-07", [ex("Curl")]), template: true };
    expect(buildCatalog([model])).toEqual([]);
  });

  it("ignore les pauses", () => {
    const rest = createRest({ id: crypto.randomUUID(), now: T, durationSec: 60 });
    expect(buildCatalog([workout("2026-10-07", [ex("A"), rest, ex("B")])])).toHaveLength(2);
  });
});

describe("buildCatalog : exercice chargé avec 2 éléments", () => {
  const withSets = (name: string, multipliers: (1 | 2)[]) =>
    createExercise({
      id: crypto.randomUUID(),
      now: T,
      exercise: { name },
      sets: multipliers.map((multiplier) => createSet(crypto.randomUUID(), { multiplier })),
    });

  it("retient le ×2 de la dernière séance, et seulement si toutes les séries le portent", () => {
    const old = workout("2026-10-01", [withSets("Curl", [1])]);
    const recent = workout("2026-10-07", [withSets("Curl", [2, 2]), withSets("Dips", [2, 1])]);
    const [dips, curl] = [
      buildCatalog([old, recent]).find((e) => e.name === "Dips"),
      buildCatalog([old, recent]).find((e) => e.name === "Curl"),
    ];
    expect(curl?.doubled).toBe(true);
    expect(dips?.doubled).toBeUndefined();
    // Retombe à 1 élément si la dernière fois c'était à 1.
    expect(buildCatalog([recent, old]).find((e) => e.name === "Curl")?.doubled).toBe(true);
    const later = workout("2026-10-09", [withSets("Curl", [1])]);
    expect(buildCatalog([recent, later]).find((e) => e.name === "Curl")?.doubled).toBeUndefined();
  });

  it("sépare la fiche enregistrée du réglage déduit", () => {
    const entry = buildCatalog([workout("2026-10-07", [withSets("Curl", [2])])])[0]!;
    expect(splitEntry(entry)).toEqual({
      exercise: { name: "Curl" },
      options: { doubled: true, defaults: undefined },
    });
    expect(splitEntry({ name: "Squat" })).toEqual({
      exercise: { name: "Squat" },
      options: { doubled: undefined, defaults: undefined },
    });
  });
});

describe("searchCatalog", () => {
  const catalog = ["Squat", "Soulevé de terre", "Développé couché", "Développé incliné"].map(
    (name) => ({ name }),
  );

  it("sans saisie, propose les plus récents", () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ name: `Exercice ${i}` }));
    expect(searchCatalog(many, "").matches).toHaveLength(6);
    expect(searchCatalog(many, "   ").exact).toBeUndefined();
  });

  it("trouve sans tenir compte des accents ni de la casse", () => {
    expect(searchCatalog(catalog, "souleve").matches.map((e) => e.name)).toEqual([
      "Soulevé de terre",
    ]);
    expect(searchCatalog(catalog, "DEVELOPPE").matches).toHaveLength(2);
  });

  it("repère le nom exact", () => {
    expect(searchCatalog(catalog, "squat").exact?.name).toBe("Squat");
    expect(searchCatalog(catalog, "squa").exact).toBeUndefined();
  });

  it("ne renvoie rien quand rien ne correspond", () => {
    expect(searchCatalog(catalog, "zzz")).toEqual({ matches: [], exact: undefined });
  });

  it("plafonne le nombre de suggestions", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ name: `Curl ${i}` }));
    expect(searchCatalog(many, "curl").matches).toHaveLength(MAX_SUGGESTIONS);
  });
});

describe("mergeCatalog", () => {
  const lib = (name: string, extra: Partial<Parameters<typeof createLibraryExercise>[0]> = {}) =>
    createLibraryExercise({ id: crypto.randomUUID(), now: T, name, ...extra });
  const history = buildCatalog([workout("2026-10-07", [ex("Squat", "Barre"), ex("Dips")])]);

  it("met la bibliothèque d'abord, puis l'historique qu'elle ne remplace pas", () => {
    const merged = mergeCatalog([lib("Pec fly", { defaults: { reps: 12 } })], history);
    expect(merged.map((entry) => entry.name)).toEqual(["Pec fly", "Dips", "Squat"]);
    expect(merged[0]?.library?.defaults).toEqual({ reps: 12 });
  });

  it("préfère la fiche de la bibliothèque à celle de l'historique, au nom près", () => {
    const merged = mergeCatalog([lib("squat", { equipment: "Machine" })], history);
    expect(merged.filter((entry) => normalize(entry.name) === "squat")).toEqual([
      expect.objectContaining({ name: "squat", equipment: "Machine" }),
    ]);
  });

  it("masque l'exercice de l'historique dont une ligne supprimée porte le nom", () => {
    const removed = { ...lib("Dips"), deletedAt: T };
    expect(mergeCatalog([removed], history).map((entry) => entry.name)).toEqual(["Squat"]);
  });

  it("une ligne vivante du même nom l'emporte sur une ligne supprimée", () => {
    const merged = mergeCatalog([{ ...lib("Dips"), deletedAt: T }, lib("Dips")], history);
    expect(merged.map((entry) => entry.name)).toContain("Dips");
  });

  it("expose les variantes de la ligne, vides sans variantes", () => {
    const withVariants = lib("Chest fly", { variants: [{ id: "v", name: "Haute" }] });
    const merged = mergeCatalog([withVariants, lib("Dips")], []);
    expect(merged.find((entry) => entry.name === "Chest fly")?.library?.variants).toEqual([
      { id: "v", name: "Haute" },
    ]);
    expect(merged.find((entry) => entry.name === "Dips")?.library?.variants).toEqual([]);
  });

  it("garde l'identité de la ligne, que splitEntry ne recopie pas dans la fiche", () => {
    const [entry] = mergeCatalog([lib("Pec fly", { defaults: { doubled: true } })], []);
    expect(splitEntry(entry!)).toEqual({
      exercise: { name: "Pec fly" },
      options: { doubled: undefined, defaults: { doubled: true } },
    });
  });
});
