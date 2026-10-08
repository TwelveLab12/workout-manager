import { describe, expect, it } from "vitest";
import { exportBackup, parseBackup } from "./backup";
import { convertLegacyExport, parseLegacyDate, type LegacyExport } from "./legacy-v3";

let n = 0;
const ids = new Map<string, string>();
const makeId = (key: string) => {
  const known = ids.get(key);
  if (known) return known;
  const id = `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
  ids.set(key, id);
  return id;
};

const stored = "2024-09-11T10:16:57.406Z";
const row = (
  id: number,
  label: string,
  extra: Partial<LegacyExport["tables"]["workout_exercises"][number]> = {},
) => ({
  id,
  workoutId: 1,
  label,
  reps: "12",
  weight: "20",
  rest: 90,
  ...extra,
});

function legacy(rows: ReturnType<typeof row>[], label = "11/09/2024"): LegacyExport {
  return {
    app: "workout-manager-v3",
    tables: {
      workouts: [{ id: 1, label, description: "Dos, biceps ", storedAt: stored }],
      workout_exercises: rows,
    },
  };
}

describe("parseLegacyDate", () => {
  it("lit les dates sans zéro initial", () => {
    expect(parseLegacyDate("1/10/2024")).toBe("2024-10-01");
    expect(parseLegacyDate("14/9/2024")).toBe("2024-09-14");
  });
  it("refuse une date impossible ou un autre format", () => {
    expect(parseLegacyDate("31/2/2024")).toBeNull();
    expect(parseLegacyDate("hier")).toBeNull();
  });
});

describe("convertLegacyExport", () => {
  it("regroupe les lignes consécutives de même libellé en un exercice à plusieurs séries", () => {
    const { workouts } = convertLegacyExport(
      legacy([row(2, "Curl "), row(1, "Curl", { reps: "10" }), row(3, "Tractions")]),
      makeId,
    );
    const items = workouts[0]?.items ?? [];
    expect(items.map((i) => i.type)).toEqual(["exercise", "rest", "exercise"]);
    const first = items[0];
    expect(first?.type === "exercise" && first.sets.map((s) => s.reps)).toEqual([10, 12]);
  });

  it("place la pause entre deux exercices et abandonne celle du dernier", () => {
    const { workouts } = convertLegacyExport(
      legacy([row(1, "A", { rest: 60 }), row(2, "B", { rest: 120 })]),
      makeId,
    );
    const items = workouts[0]?.items ?? [];
    expect(items.map((i) => i.type)).toEqual(["exercise", "rest", "exercise"]);
    expect(items[1]?.type === "rest" && items[1].durationSec).toBe(60);
  });

  it("lit une pause saisie en texte comme des minutes, ignore une pause nulle", () => {
    const { workouts } = convertLegacyExport(
      legacy([row(1, "A", { rest: "1.5" }), row(2, "B", { rest: 0 }), row(3, "C")]),
      makeId,
    );
    const items = workouts[0]?.items ?? [];
    expect(items.map((i) => i.type)).toEqual(["exercise", "rest", "exercise", "exercise"]);
    expect(items[1]?.type === "rest" && items[1].durationSec).toBe(90);
  });

  it("convertit poids, multiplicateur et équipement", () => {
    const { workouts } = convertLegacyExport(
      legacy([
        row(1, "Oiseau", { weight: "7.5", doubleWeight: true, equipment: "cable" }),
        row(2, "X", { equipment: "-", weight: "" }),
      ]),
      makeId,
    );
    const [a, , b] = workouts[0]?.items ?? [];
    expect(a?.type === "exercise" && a.sets[0]).toMatchObject({
      weight: 7.5,
      multiplier: 2,
      unit: "kg",
    });
    expect(a?.type === "exercise" && a.exercise.equipment).toBe("cable");
    expect(b?.type === "exercise" && b.exercise.equipment).toBeUndefined();
    expect(b?.type === "exercise" && b.sets[0]?.weight).toBe(0);
  });

  it("signale les séances sans date ou sans exercice au lieu de les perdre en silence", () => {
    expect(convertLegacyExport(legacy([row(1, "A")], "??"), makeId).skipped).toHaveLength(1);
    expect(convertLegacyExport(legacy([]), makeId).skipped).toHaveLength(1);
  });

  it("convertit doubleReps en exercice unilatéral, sans doubler la charge", () => {
    const { workouts } = convertLegacyExport(
      legacy([row(1, "Curl", { doubleReps: true })]),
      makeId,
    );
    const item = workouts[0]?.items[0];
    expect(item?.type === "exercise" && item.sets[0]?.multiplier).toBe(1);
    expect(item?.type === "exercise" && item.exercise.unilateral).toBe(true);
  });

  it("garde le premier cran de poulie renseigné sur l'exercice", () => {
    const { workouts } = convertLegacyExport(
      legacy([
        row(1, "Tirage", { cablePosition: "" }),
        row(2, "Tirage", { cablePosition: "12" }),
        row(3, "Tirage", { cablePosition: "14" }),
      ]),
      makeId,
    );
    const item = workouts[0]?.items[0];
    expect(item?.type === "exercise" && item.exercise.cablePositions).toEqual([12]);
  });

  it("produit une sauvegarde acceptée par parseBackup", () => {
    const { workouts } = convertLegacyExport(
      legacy([row(1, "A"), row(2, "B", { label: "", doubleReps: true })]),
      makeId,
    );
    const parsed = parseBackup(exportBackup(workouts, "2026-10-07T00:00:00.000Z"));
    expect(parsed).toMatchObject({ ok: true });
  });
});
