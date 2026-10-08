import { describe, expect, it } from "vitest";
import { createExercise, createRest, createSet } from "./operations";
import { countItemsSets, countSets } from "./set-count";

const NOW = "2026-10-08T10:00:00.000Z";
const curl = (unilateral: boolean) =>
  createExercise({
    id: "e",
    now: NOW,
    exercise: { name: "Curl concentré", unilateral },
    sets: [createSet("a", { done: true }), createSet("b"), createSet("c", { done: true })],
  });

describe("countSets", () => {
  it("compte les séries telles quelles hors unilatéral", () => {
    expect(countSets(curl(false))).toBe(3);
    expect(countSets(curl(false), true)).toBe(2);
  });

  it("double les séries d'un exercice unilatéral (gauche + droite)", () => {
    expect(countSets(curl(true))).toBe(6);
    expect(countSets(curl(true), true)).toBe(4);
  });
});

describe("countItemsSets", () => {
  it("additionne les exercices et ignore les pauses", () => {
    const items = [curl(true), createRest({ id: "r", now: NOW, durationSec: 60 }), curl(false)];
    expect(countItemsSets(items)).toBe(9);
    expect(countItemsSets(items, true)).toBe(6);
  });
});
