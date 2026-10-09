import { describe, expect, it } from "vitest";
import {
  addExercise,
  createExercise,
  createRest,
  createSet,
  createWorkout,
  insertRestAfter,
} from "./operations";
import { estimatedOneRepMax, setLoad, setVolume, summarizeWorkout } from "./session-summary";
import type { ExerciseRef, Workout, WorkoutSet } from "./workout";

const T = "2026-10-07T12:00:00.000Z";

function workoutOf(...exercises: { ref: ExerciseRef; sets: Partial<WorkoutSet>[] }[]): Workout {
  let current = createWorkout({ id: "w", date: "2026-10-07", now: T });
  exercises.forEach(({ ref, sets }, i) => {
    const item = createExercise({
      id: `e${i}`,
      now: T,
      exercise: ref,
      sets: sets.map((values, j) => createSet(`e${i}s${j}`, values)),
    });
    const result = addExercise(current, item, T);
    if (!result.ok) throw new Error("fixture");
    current = result.workout;
  });
  return current;
}

describe("setLoad et setVolume", () => {
  it("la charge est le poids par élément × les éléments chargés", () => {
    expect(setLoad({ weight: 12, multiplier: 2 })).toBe(24);
    expect(setLoad({ weight: 100, multiplier: 1 })).toBe(100);
  });

  it("le volume est reps × charge totale, doublé pour un exercice unilatéral", () => {
    expect(setVolume({ reps: 8, weight: 12, multiplier: 2 }, false)).toBe(192);
    expect(setVolume({ reps: 8, weight: 12, multiplier: 2 }, true)).toBe(384);
    expect(setVolume({ reps: 10, weight: 22.5, multiplier: 1 }, false)).toBe(225);
  });
});

describe("estimatedOneRepMax (Epley)", () => {
  it("estime la charge maximale, arrondie au demi-kilo", () => {
    expect(estimatedOneRepMax(100, 5)).toBe(116.5);
    expect(estimatedOneRepMax(100, 1)).toBe(100);
  });

  it("ne dit rien sans répétition, sans charge, ni au-delà de 12 répétitions", () => {
    expect(estimatedOneRepMax(100, 0)).toBeUndefined();
    expect(estimatedOneRepMax(0, 8)).toBeUndefined();
    expect(estimatedOneRepMax(60, 13)).toBeUndefined();
    expect(estimatedOneRepMax(60, 12)).toBe(84);
  });
});

describe("summarizeWorkout", () => {
  const squat = {
    ref: { name: "Squat", equipment: "Barre" },
    sets: [
      { reps: 5, weight: 100, done: true },
      { reps: 5, weight: 110, done: true },
      { reps: 5, weight: 120, done: false },
    ],
  };
  const curl = {
    ref: { name: "Curl", equipment: "Haltère" },
    sets: [{ reps: 8, weight: 12, multiplier: 2 as const, done: true }],
  };

  it("ne compte dans le volume que les séries validées, et liste les autres", () => {
    const summary = summarizeWorkout(workoutOf(squat));
    const [exercise] = summary.exercises;
    expect(exercise?.sets.map((s) => s.volume)).toEqual([500, 550, undefined]);
    expect(exercise?.volume).toEqual({ kg: 1050 });
    expect(exercise?.topLoad).toEqual({ kg: 110 });
    expect(exercise?.oneRepMax).toEqual({ kg: 128.5 });
    expect(summary).toMatchObject({ doneSets: 2, totalSets: 3, volume: { kg: 1050 } });
  });

  it("additionne les exercices et détaille le poids ×2", () => {
    const summary = summarizeWorkout(workoutOf(squat, curl));
    expect(summary.volume).toEqual({ kg: 1050 + 192 });
    expect(summary.exercises[1]?.sets[0]).toMatchObject({ load: 24, volume: 192 });
    expect(summary.exercises[1]?.topLoad).toEqual({ kg: 24 });
  });

  it("compte les deux côtés d'un exercice unilatéral, en volume comme en séries", () => {
    const unilateral = {
      ref: { name: "Fentes", unilateral: true },
      sets: [
        { reps: 10, weight: 20, done: true },
        { reps: 10, weight: 20, done: false },
      ],
    };
    const summary = summarizeWorkout(workoutOf(unilateral));
    expect(summary.exercises[0]).toMatchObject({
      volume: { kg: 400 },
      doneSets: 2,
      totalSets: 4,
    });
    expect(summary).toMatchObject({ doneSets: 2, totalSets: 4 });
  });

  it("ne mélange pas kg et lb, et ignore les pauses", () => {
    const mixed = workoutOf(
      { ref: { name: "A" }, sets: [{ reps: 10, weight: 50, unit: "kg", done: true }] },
      { ref: { name: "B" }, sets: [{ reps: 10, weight: 100, unit: "lb", done: true }] },
    );
    const withRest = insertRestAfter(
      mixed,
      "e0",
      createRest({ id: "r", now: T, durationSec: 60 }),
      T,
    );
    if (!withRest.ok) throw new Error("fixture");
    const summary = summarizeWorkout(withRest.workout);
    expect(summary.volume).toEqual({ kg: 500, lb: 1000 });
    expect(summary.exercises).toHaveLength(2);
  });

  it("une séance sans série validée a un volume vide", () => {
    const summary = summarizeWorkout(workoutOf({ ref: { name: "A" }, sets: [{ done: false }] }));
    expect(summary.volume).toEqual({});
    expect(summary).toMatchObject({ doneSets: 0, totalSets: 1 });
  });
});
