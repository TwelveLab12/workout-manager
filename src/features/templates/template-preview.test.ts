import { describe, expect, it } from "vitest";
import { createExercise, createRest, createSet, createWorkout } from "@/domain/operations";
import type { Workout } from "@/domain/workout";
import { collapsedCount, templateExercises, templateSummary } from "./template-preview";

const T = "2026-11-13T12:00:00.000Z";
const sets = (n: number) => Array.from({ length: n }, (_, i) => createSet(`s${i}`));

function routine(): Workout {
  return {
    ...createWorkout({ id: "r", date: "2026-11-13", now: T }),
    template: true,
    items: [
      createExercise({ id: "a", now: T, exercise: { name: "Squat" }, sets: sets(3) }),
      createRest({ id: "p", now: T, durationSec: 120 }),
      createExercise({
        id: "b",
        now: T,
        exercise: { name: "Fente bulgare", unilateral: true },
        sets: sets(2),
      }),
      createExercise({ id: "c", now: T, exercise: { name: "Gainage" }, sets: sets(1) }),
    ],
  };
}

describe("templateExercises", () => {
  it("liste les exercices dans l'ordre, sans les pauses, un unilatéral comptant double", () => {
    expect(templateExercises(routine())).toEqual([
      { id: "a", name: "Squat", sets: 3 },
      { id: "b", name: "Fente bulgare", sets: 4 },
      { id: "c", name: "Gainage", sets: 1 },
    ]);
  });
});

describe("templateSummary", () => {
  it("compte exercices et séries, au singulier comme au pluriel", () => {
    expect(templateSummary(routine())).toBe("3 exercices · 8 séries");
    const empty = { ...routine(), items: [] };
    expect(templateSummary(empty)).toBe("0 exercice · 0 série");
  });
});

describe("collapsedCount", () => {
  it("affiche tout jusqu'à 5 exercices, puis les 4 premiers : jamais « + 1 autre »", () => {
    expect([0, 1, 5, 6, 7, 12].map(collapsedCount)).toEqual([0, 1, 5, 4, 4, 4]);
  });
});
