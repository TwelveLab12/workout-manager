import { describe, expect, it } from "vitest";
import { createExercise, createRest, createSet } from "./operations";
import { validateItems } from "./rules";

const NOW = "2026-10-07T12:00:00.000Z";
const ex = (id: string) => createExercise({ id, now: NOW, exercise: { name: id } });
const rest = (id: string, durationSec = 90) => createRest({ id, now: NOW, durationSec });
const codes = (items: Parameters<typeof validateItems>[0]) =>
  validateItems(items).map((issue) => `${issue.code}:${issue.itemId}`);

describe("validateItems : règle des pauses", () => {
  it("accepte une séance vide", () => {
    expect(validateItems([])).toEqual([]);
  });

  it("accepte des exercices sans pause", () => {
    expect(validateItems([ex("a"), ex("b")])).toEqual([]);
  });

  it("accepte une pause entre deux exercices", () => {
    expect(validateItems([ex("a"), rest("r"), ex("b")])).toEqual([]);
  });

  it("accepte une pause entre chaque paire d'exercices", () => {
    expect(validateItems([ex("a"), rest("r1"), ex("b"), rest("r2"), ex("c")])).toEqual([]);
  });

  it("refuse une pause en premier", () => {
    expect(codes([rest("r"), ex("a")])).toEqual(["rest-first:r"]);
  });

  it("refuse une pause en dernier", () => {
    expect(codes([ex("a"), rest("r")])).toEqual(["rest-last:r"]);
  });

  it("refuse une pause seule (première et dernière)", () => {
    expect(codes([rest("r")])).toEqual(["rest-first:r", "rest-last:r"]);
  });

  it("refuse deux pauses consécutives, en désignant la seconde", () => {
    expect(codes([ex("a"), rest("r1"), rest("r2"), ex("b")])).toEqual(["rest-consecutive:r2"]);
  });

  it("refuse une durée de pause nulle, négative ou non entière", () => {
    for (const durationSec of [0, -30, 1.5, Number.NaN]) {
      expect(codes([ex("a"), rest("r", durationSec), ex("b")])).toEqual(["rest-duration:r"]);
    }
  });
});

describe("validateItems : séries", () => {
  const withSet = (values: Parameters<typeof createSet>[1]) =>
    createExercise({
      id: "a",
      now: NOW,
      exercise: { name: "a" },
      sets: [createSet("s", values)],
    });

  it("accepte une série avec un poids décimal et le multiplicateur ×2", () => {
    expect(validateItems([withSet({ reps: 6, weight: 62.5, multiplier: 2 })])).toEqual([]);
  });

  it("accepte un exercice sans série", () => {
    expect(validateItems([ex("a")])).toEqual([]);
  });

  it("refuse des répétitions négatives ou non entières, ou un poids négatif", () => {
    for (const values of [{ reps: -1 }, { reps: 2.5 }, { weight: -5 }, { weight: Infinity }]) {
      expect(validateItems([withSet(values)])).toEqual([
        { code: "set-invalid", itemId: "a", setId: "s" },
      ]);
    }
  });

  it("refuse un multiplicateur autre que 1 ou 2", () => {
    expect(validateItems([withSet({ multiplier: 3 as 1 })])).toHaveLength(1);
  });
});

describe("validateItems : variantes de série (ADR 0024)", () => {
  const withSet = (values: Parameters<typeof createSet>[1]) =>
    createExercise({
      id: "a",
      now: NOW,
      exercise: { name: "Curl" },
      sets: [createSet("s", values)],
    });

  it("accepte une série enchaînée (pause 0), un libellé et un réglage propres", () => {
    expect(
      validateItems([withSet({ restSec: 0, label: "Haltères alternés", cablePositions: [7, 9] })]),
    ).toEqual([]);
  });

  it("refuse un libellé vide, une pause négative et trois poulies", () => {
    for (const values of [{ label: " " }, { restSec: -1 }, { cablePositions: [1, 2, 3] }]) {
      expect(codes([withSet(values)])).toEqual(["set-invalid:a"]);
    }
  });
});
