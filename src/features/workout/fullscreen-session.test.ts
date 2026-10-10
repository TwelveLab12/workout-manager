import { describe, expect, it } from "vitest";
import { createExercise, createSet } from "@/domain/operations";
import { firstSetOfExercise, firstUnvalidatedSet, flattenSets } from "./fullscreen-session";

const T = "2026-10-07T12:00:00.000Z";
const exercise = (name: string, sets: number) =>
  createExercise({
    id: name,
    now: T,
    exercise: { name },
    sets: Array.from({ length: sets }, (_, i) => createSet(`${name}-${i}`)),
  });

describe("flattenSets", () => {
  it("met toutes les séries à plat, dans l'ordre, avec leur rang dans l'exercice", () => {
    const flat = flattenSets([exercise("A", 2), exercise("B", 1)]);
    expect(flat.map((p) => `${p.exercise.id}:${p.rank}`)).toEqual(["A:0", "A:1", "B:0"]);
  });

  it("est vide sans série", () => {
    expect(flattenSets([exercise("A", 0)])).toEqual([]);
  });
});

describe("firstSetOfExercise", () => {
  const exercises = [exercise("A", 2), exercise("Vide", 0), exercise("B", 3), exercise("C", 1)];
  const flat = flattenSets(exercises);

  it("vise la première série du premier et du dernier exercice qui en a", () => {
    expect(firstSetOfExercise(exercises, flat, 0)).toBe(0);
    expect(firstSetOfExercise(exercises, flat, -1)).toBe(5);
  });

  it("retombe sur 0 quand il n'y a aucune série", () => {
    expect(firstSetOfExercise([exercise("A", 0)], [], 0)).toBe(0);
  });
});

describe("firstUnvalidatedSet", () => {
  const withDone = (...done: boolean[]) =>
    flattenSets([
      createExercise({
        id: "A",
        now: T,
        exercise: { name: "A" },
        sets: done.map((value, i) => createSet(`s${i}`, { done: value })),
      }),
    ]);

  it("vise la première série non validée, même si des suivantes le sont", () => {
    expect(firstUnvalidatedSet(withDone(true, false, true, false))).toBe(1);
    expect(firstUnvalidatedSet(withDone(false, true))).toBe(0);
  });

  it("vise la dernière série quand tout est validé", () => {
    expect(firstUnvalidatedSet(withDone(true, true, true))).toBe(2);
  });

  it("retombe sur 0 sans série", () => {
    expect(firstUnvalidatedSet([])).toBe(0);
  });
});
