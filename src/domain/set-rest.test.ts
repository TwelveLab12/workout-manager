import { describe, expect, it } from "vitest";
import { createExercise, createRest, createSet } from "./operations";
import { hasRest, isChainedToNext, restAfterExercise, restAfterSet, restToStart } from "./set-rest";

const NOW = "2026-10-08T10:00:00.000Z";
const exercise = (restSec: number | undefined, overrides: (number | undefined)[]) =>
  createExercise({
    id: "e",
    now: NOW,
    exercise: { name: "Squat", restSec },
    sets: overrides.map((override, i) => createSet(`s${i}`, { restSec: override })),
  });

describe("restAfterSet", () => {
  it("prend la pause de l'exercice pour chaque série sauf la dernière", () => {
    const squat = exercise(90, [undefined, undefined, undefined]);
    expect([0, 1, 2].map((i) => restAfterSet(squat, i))).toEqual([90, 90, 0]);
  });

  it("préfère la pause propre à la série", () => {
    const squat = exercise(90, [undefined, 150, undefined]);
    expect([0, 1, 2].map((i) => restAfterSet(squat, i))).toEqual([90, 150, 0]);
  });

  it("n'a aucune pause sans réglage, ni pour une série inconnue", () => {
    const squat = exercise(undefined, [undefined, undefined]);
    expect(restAfterSet(squat, 0)).toBe(0);
    expect(restAfterSet(squat, 5)).toBe(0);
  });

  it("enchaîne sans pause quand la série porte 0, malgré la pause de l'exercice", () => {
    const curl = exercise(90, [undefined, 0, undefined]);
    expect([0, 1, 2].map((i) => restAfterSet(curl, i))).toEqual([90, 0, 0]);
    expect([0, 1, 2].map((i) => isChainedToNext(curl, i))).toEqual([false, true, false]);
  });

  it("ne dit pas enchaînée d'une dernière série", () => {
    expect(isChainedToNext(exercise(undefined, [0]), 0)).toBe(false);
  });
});

describe("restAfterExercise", () => {
  const ex = (id: string) => createExercise({ id, now: NOW, exercise: { name: id } });
  const rest = (id: string) => createRest({ id, now: NOW, durationSec: 90 });

  it("renvoie la pause placée juste après l'exercice", () => {
    const items = [ex("a"), rest("r1"), ex("b"), ex("c")];
    expect(restAfterExercise(items, "a")?.id).toBe("r1");
  });

  it("ne renvoie rien pour un exercice suivi d'un autre, pour le dernier, ni pour un inconnu", () => {
    const items = [ex("a"), rest("r1"), ex("b"), ex("c")];
    expect(restAfterExercise(items, "b")).toBeUndefined();
    expect(restAfterExercise(items, "c")).toBeUndefined();
    expect(restAfterExercise(items, "zzz")).toBeUndefined();
    expect(restAfterExercise([], "a")).toBeUndefined();
  });
});

describe("restToStart", () => {
  const squat = exercise(90, [undefined, 150, 0, undefined]);
  const between = createRest({ id: "r", now: NOW, durationSec: 120 });
  const next = createExercise({ id: "f", now: NOW, exercise: { name: "Tirage" } });

  it("lance la pause de la série, sinon celle de l'exercice", () => {
    expect(restToStart([squat, between, next], squat, "s0")).toEqual({ id: "s0", seconds: 90 });
    expect(restToStart([squat, between, next], squat, "s1")).toEqual({ id: "s1", seconds: 150 });
  });

  it("lance la pause entre exercices après la dernière série, et elle seule", () => {
    expect(restToStart([squat, between, next], squat, "s3")).toEqual({ id: "r", seconds: 120 });
    // Enchaînée sans pause : la pause entre exercices ne la remplace pas.
    expect(restToStart([squat, between, next], squat, "s2")).toBeUndefined();
  });

  it("ne lance rien sans pause réglée, ni après le dernier exercice", () => {
    const plain = exercise(undefined, [undefined, undefined]);
    expect(restToStart([plain, between, next], plain, "s0")).toBeUndefined();
    expect(restToStart([plain], plain, "s1")).toBeUndefined();
  });

  it("ne lance rien pour une série inconnue", () => {
    expect(restToStart([squat, between, next], squat, "zzz")).toBeUndefined();
  });
});

describe("hasRest", () => {
  const between = createRest({ id: "r", now: NOW, durationSec: 60 });
  const items = [exercise(90, [undefined, 0, undefined]), between];

  it("reconnaît la pause d'une série et une pause entre exercices", () => {
    expect(hasRest(items, "s0")).toBe(true);
    expect(hasRest(items, "r")).toBe(true);
  });

  it("ne reconnaît plus une pause retirée", () => {
    expect(hasRest(items, "s9")).toBe(false);
    expect(hasRest([], "r")).toBe(false);
  });

  it("ne donne pas de pause à la dernière série, ni à une série sans pause réglée ou enchaînée", () => {
    expect(hasRest(items, "s2")).toBe(false);
    expect(hasRest(items, "s1")).toBe(false);
    expect(hasRest([exercise(undefined, [undefined, undefined])], "s0")).toBe(false);
  });
});
