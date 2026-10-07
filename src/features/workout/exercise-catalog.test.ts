import { describe, expect, it } from "vitest";
import { createExercise, createRest, createWorkout } from "@/domain/operations";
import type { Workout, WorkoutItem } from "@/domain/workout";
import { buildCatalog, MAX_SUGGESTIONS, normalize, searchCatalog } from "./exercise-catalog";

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

  it("ignore les pauses", () => {
    const rest = createRest({ id: crypto.randomUUID(), now: T, durationSec: 60 });
    expect(buildCatalog([workout("2026-10-07", [ex("A"), rest, ex("B")])])).toHaveLength(2);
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
