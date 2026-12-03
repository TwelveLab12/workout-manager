import { expect, it } from "vitest";
import { findExercise } from "./find-exercise";
import { createExercise, createRest } from "./operations";

const T = "2026-10-08T10:00:00.000Z";
const exercise = (id: string) => createExercise({ id, now: T, exercise: { name: id } });
const rest = createRest({ id: "pause", now: T, durationSec: 90 });
const squat = exercise("squat");
const items = [exercise("tirage"), rest, squat];

it("trouve l'exercice qui porte l'identifiant", () => {
  expect(findExercise(items, "squat")).toBe(squat);
});

it("ne trouve ni une pause, ni un exercice absent", () => {
  expect(findExercise(items, "pause")).toBeUndefined();
  expect(findExercise(items, "absent")).toBeUndefined();
  expect(findExercise([], "squat")).toBeUndefined();
});
