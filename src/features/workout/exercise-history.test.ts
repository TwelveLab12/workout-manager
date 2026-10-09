import { describe, expect, it } from "vitest";
import { addExercise, createExercise, createSet, createWorkout } from "@/domain/operations";
import type { Workout } from "@/domain/workout";
import { exerciseHistory, MAX_HISTORY_SESSIONS } from "./exercise-history";

const T = "2026-10-07T12:00:00.000Z";

function session(
  date: string,
  exercises: { name: string; sets: number; unilateral?: boolean }[],
  over: Partial<Workout> = {},
): Workout {
  let current: Workout = {
    ...createWorkout({ id: crypto.randomUUID(), date, now: T }),
    ...over,
  };
  for (const { name, sets, unilateral } of exercises) {
    const item = createExercise({
      id: crypto.randomUUID(),
      now: T,
      exercise: { name, unilateral },
      sets: Array.from({ length: sets }, () => createSet(crypto.randomUUID())),
    });
    const result = addExercise(current, item, T);
    if (!result.ok) throw new Error("fixture");
    current = result.workout;
  }
  return current;
}

describe("exerciseHistory", () => {
  it("renvoie les séances où l'exercice a été fait, la plus récente d'abord", () => {
    const old = session("2026-10-01", [{ name: "Squat", sets: 2 }]);
    const recent = session("2026-10-05", [
      { name: "Tirage", sets: 1 },
      { name: "squat", sets: 3 },
    ]);
    const other = session("2026-10-06", [{ name: "Dips", sets: 1 }]);
    const result = exerciseHistory([old, other, recent], "Squat");
    expect(result.map((s) => s.workoutId)).toEqual([recent.id, old.id]);
    expect(result[0]?.sets).toHaveLength(3);
  });

  it("ignore la séance affichée, les modèles et les séances sans série", () => {
    const shown = session("2026-10-07", [{ name: "Squat", sets: 2 }]);
    const model = session("2026-10-06", [{ name: "Squat", sets: 2 }], { template: true });
    const empty = session("2026-10-05", [{ name: "Squat", sets: 0 }]);
    const past = session("2026-10-04", [{ name: "Squat", sets: 1 }]);
    expect(
      exerciseHistory([shown, model, empty, past], "Squat", shown.id).map((s) => s.workoutId),
    ).toEqual([past.id]);
  });

  it("plafonne le nombre de séances et retient le côté unilatéral", () => {
    const many = Array.from({ length: MAX_HISTORY_SESSIONS + 4 }, (_, i) =>
      session(`2026-09-${String(i + 1).padStart(2, "0")}`, [
        { name: "Curl", sets: 1, unilateral: true },
      ]),
    );
    const result = exerciseHistory(many, "curl");
    expect(result).toHaveLength(MAX_HISTORY_SESSIONS);
    expect(result[0]?.unilateral).toBe(true);
    expect(result[0]?.date).toBe("2026-09-14");
  });

  it("ne renvoie rien pour un nom vide", () => {
    expect(exerciseHistory([session("2026-10-01", [{ name: "Squat", sets: 1 }])], "  ")).toEqual(
      [],
    );
  });
});
