import { describe, expect, it } from "vitest";
import { createExercise, createRest, createSet } from "@/domain/operations";
import { afterExerciseRemoved, afterRestRemoved, afterSetRemoved } from "./focus-targets";

const T = "2026-10-08T10:00:00.000Z";
const exercise = (id: string, sets: string[] = []) =>
  createExercise({ id, now: T, exercise: { name: id }, sets: sets.map((s) => createSet(s)) });
const rest = (id: string) => createRest({ id, now: T, durationSec: 90 });

describe("après la suppression d'un exercice", () => {
  const items = [exercise("a"), rest("r"), exercise("b"), exercise("c")];

  it("vise l'exercice suivant, par-dessus une pause", () => {
    expect(afterExerciseRemoved(items, "a")).toEqual(["exercise:b"]);
    expect(afterExerciseRemoved(items, "b")).toEqual(["exercise:c"]);
  });

  it("vise le précédent après le dernier", () => {
    expect(afterExerciseRemoved(items, "c")).toEqual(["exercise:b"]);
  });

  it("ne vise rien quand il n'en reste plus", () => {
    expect(afterExerciseRemoved([exercise("a")], "a")).toEqual([]);
  });
});

describe("après la suppression d'une série", () => {
  const squat = exercise("squat", ["s0", "s1", "s2"]);

  it("vise la suivante, puis « + Série »", () => {
    expect(afterSetRemoved(squat, "s0")).toEqual(["set:s1", "add-set:squat"]);
    expect(afterSetRemoved(squat, "s1")).toEqual(["set:s2", "add-set:squat"]);
  });

  it("vise la précédente après la dernière", () => {
    expect(afterSetRemoved(squat, "s2")).toEqual(["set:s1", "add-set:squat"]);
  });

  it("vise « + Série » quand il n'en reste plus", () => {
    expect(afterSetRemoved(exercise("squat", ["s0"]), "s0")).toEqual(["add-set:squat"]);
  });
});

describe("après la suppression d'une pause", () => {
  it("vise l'exercice qui la précède, puis « + Repos »", () => {
    const items = [exercise("a"), rest("r"), exercise("b")];
    expect(afterRestRemoved(items, "r")).toEqual(["exercise:a", "add-rest"]);
  });
});
