import { describe, expect, it } from "vitest";
import {
  addExercise,
  addSet,
  addSetWith,
  createExercise,
  createRest,
  createEmptyTemplate,
  createTemplate,
  createWorkoutFromTemplate,
  createSet,
  createWorkout,
  DEFAULT_SET,
  duplicateSet,
  finishWorkout,
  insertRestAfter,
  moveExercise,
  moveItem,
  moveSet,
  removeExercise,
  removeRest,
  removeSet,
  reopenWorkout,
  setExerciseMultiplier,
  updateExerciseRef,
  updateRestDuration,
  updateSet,
  updateTemplateFromWorkout,
  updateWorkoutInfo,
  isValidDate,
  type OperationResult,
} from "./operations";
import type { Workout, WorkoutItem } from "./workout";

const T0 = "2026-10-07T12:00:00.000Z";
const T1 = "2026-10-07T12:05:00.000Z";

const ex = (id: string, setIds: string[] = []) =>
  createExercise({
    id,
    now: T0,
    exercise: { name: id },
    sets: setIds.map((setId) => createSet(setId, { reps: 8, weight: 60 })),
  });
const rest = (id: string) => createRest({ id, now: T0, durationSec: 120 });

function workoutOf(...items: WorkoutItem[]): Workout {
  return { ...createWorkout({ id: "w", date: "2026-10-07", now: T0 }), items };
}
const ids = (workout: Workout) => workout.items.map((item) => item.id);
function expectOk(result: OperationResult): Workout {
  if (!result.ok) throw new Error(`échec inattendu : ${JSON.stringify(result.issues)}`);
  return result.workout;
}
const issueCodes = (result: OperationResult) => (result.ok ? [] : result.issues.map((i) => i.code));

describe("createWorkout", () => {
  it("prépare la synchro : horodatages posés, deletedAt nul, aucun élément", () => {
    expect(createWorkout({ id: "w", date: "2026-10-07", now: T0 })).toMatchObject({
      id: "w",
      createdAt: T0,
      updatedAt: T0,
      deletedAt: null,
      endedAt: null,
      items: [],
    });
  });
});

describe("addExercise", () => {
  it("ajoute à la fin, met updatedAt à jour et laisse l'original intact", () => {
    const before = workoutOf(ex("a"));
    const after = expectOk(addExercise(before, ex("b"), T1));
    expect(ids(after)).toEqual(["a", "b"]);
    expect(after.updatedAt).toBe(T1);
    expect(after.createdAt).toBe(T0);
    expect(ids(before)).toEqual(["a"]);
    expect(before.updatedAt).toBe(T0);
  });
});

describe("insertRestAfter", () => {
  it("insère une pause entre deux exercices", () => {
    const result = insertRestAfter(workoutOf(ex("a"), ex("b")), "a", rest("r"), T1);
    expect(ids(expectOk(result))).toEqual(["a", "r", "b"]);
  });

  it("refuse une pause après le dernier exercice", () => {
    const result = insertRestAfter(workoutOf(ex("a"), ex("b")), "b", rest("r"), T1);
    expect(issueCodes(result)).toEqual(["rest-last"]);
  });

  it("refuse une seconde pause au même endroit", () => {
    const result = insertRestAfter(workoutOf(ex("a"), rest("r1"), ex("b")), "a", rest("r2"), T1);
    expect(issueCodes(result)).toEqual(["rest-consecutive"]);
  });

  it("refuse un identifiant qui n'est pas un exercice", () => {
    const base = workoutOf(ex("a"), rest("r1"), ex("b"));
    expect(issueCodes(insertRestAfter(base, "r1", rest("r2"), T1))).toEqual(["item-not-found"]);
    expect(issueCodes(insertRestAfter(base, "absent", rest("r2"), T1))).toEqual(["item-not-found"]);
  });
});

describe("removeExercise", () => {
  it("retire aussi la pause suivante", () => {
    const result = removeExercise(workoutOf(ex("a"), rest("r"), ex("b")), "a", T1);
    expect(ids(expectOk(result))).toEqual(["b"]);
  });

  it("retire la pause précédente quand l'exercice est le dernier", () => {
    const result = removeExercise(workoutOf(ex("a"), rest("r"), ex("b")), "b", T1);
    expect(ids(expectOk(result))).toEqual(["a"]);
  });

  it("garde l'autre pause quand l'exercice retiré est au milieu", () => {
    const base = workoutOf(ex("a"), rest("r1"), ex("b"), rest("r2"), ex("c"));
    expect(ids(expectOk(removeExercise(base, "b", T1)))).toEqual(["a", "r1", "c"]);
  });

  it("ne touche à aucune pause quand l'exercice n'en a pas de voisine", () => {
    expect(ids(expectOk(removeExercise(workoutOf(ex("a"), ex("b")), "a", T1)))).toEqual(["b"]);
  });

  it("refuse un identifiant qui désigne une pause", () => {
    const result = removeExercise(workoutOf(ex("a"), rest("r"), ex("b")), "r", T1);
    expect(issueCodes(result)).toEqual(["item-not-found"]);
  });
});

describe("removeRest et updateRestDuration", () => {
  const base = workoutOf(ex("a"), rest("r"), ex("b"));

  it("retire une pause", () => {
    expect(ids(expectOk(removeRest(base, "r", T1)))).toEqual(["a", "b"]);
  });

  it("change la durée d'une pause", () => {
    const after = expectOk(updateRestDuration(base, "r", 45, T1));
    expect(after.items[1]).toMatchObject({ type: "rest", durationSec: 45, updatedAt: T1 });
  });

  it("refuse une durée invalide", () => {
    expect(issueCodes(updateRestDuration(base, "r", 0, T1))).toEqual(["rest-duration"]);
  });

  it("refuse un identifiant qui n'est pas une pause", () => {
    expect(issueCodes(removeRest(base, "a", T1))).toEqual(["item-not-found"]);
    expect(issueCodes(updateRestDuration(base, "a", 30, T1))).toEqual(["item-not-found"]);
  });
});

describe("moveItem", () => {
  const base = workoutOf(ex("a"), rest("r"), ex("b"), ex("c"));

  it("échange deux exercices en gardant la pause entre eux", () => {
    expect(ids(expectOk(moveItem(base, "c", 2, T1)))).toEqual(["a", "r", "c", "b"]);
  });

  it("refuse de placer une pause en premier", () => {
    expect(issueCodes(moveItem(base, "r", 0, T1))).toEqual(["rest-first"]);
  });

  it("refuse de laisser une pause en dernier", () => {
    expect(issueCodes(moveItem(base, "r", 3, T1))).toEqual(["rest-last"]);
  });

  it("refuse un déplacement qui rend deux pauses consécutives", () => {
    const two = workoutOf(ex("a"), rest("r1"), ex("b"), rest("r2"), ex("c"));
    expect(issueCodes(moveItem(two, "b", 4, T1))).toEqual(["rest-consecutive"]);
  });

  it("refuse une position hors de la liste", () => {
    expect(issueCodes(moveItem(base, "a", 9, T1))).toEqual(["item-not-found"]);
    expect(issueCodes(moveItem(base, "absent", 0, T1))).toEqual(["item-not-found"]);
  });
});

describe("updateExerciseRef", () => {
  it("modifie le nom, l'équipement et la description", () => {
    const after = expectOk(
      updateExerciseRef(
        workoutOf(ex("a")),
        "a",
        { name: "Squat", equipment: "Barre", description: "Dos droit" },
        T1,
      ),
    );
    expect(after.items[0]).toMatchObject({
      exercise: { name: "Squat", equipment: "Barre", description: "Dos droit" },
      updatedAt: T1,
    });
  });
});

describe("séries", () => {
  const setsOf = (workout: Workout) => {
    const item = workout.items[0];
    if (item?.type !== "exercise") throw new Error("exercice attendu");
    return item.sets;
  };

  it("addSetWith ajoute une série aux valeurs données et peut enchaîner la précédente", () => {
    const base = workoutOf(
      createExercise({
        id: "a",
        now: T0,
        exercise: { name: "a" },
        sets: [createSet("s1", { restSec: 90 })],
      }),
    );
    const sets = setsOf(
      expectOk(
        addSetWith(base, "a", "s2", { reps: 12, weight: 10, label: "Haltères alternés" }, true, T1),
      ),
    );
    expect(sets[0]?.restSec).toBe(0);
    expect(sets[1]).toMatchObject({ id: "s2", reps: 12, weight: 10, label: "Haltères alternés" });
    expect(sets[1]?.restSec).toBeUndefined();

    const unchained = setsOf(expectOk(addSetWith(base, "a", "s2", {}, false, T1)));
    expect(unchained[0]?.restSec).toBe(90);
  });

  it("addSet reprend les valeurs de la dernière série, non cochée", () => {
    const base = workoutOf(
      createExercise({
        id: "a",
        now: T0,
        exercise: { name: "a" },
        sets: [createSet("s1", { reps: 6, weight: 62.5, multiplier: 2, done: true })],
      }),
    );
    const sets = setsOf(expectOk(addSet(base, "a", "s2", T1)));
    expect(sets.map((s) => s.id)).toEqual(["s1", "s2"]);
    expect(sets[1]).toEqual({
      id: "s2",
      reps: 6,
      weight: 62.5,
      unit: "kg",
      multiplier: 2,
      done: false,
    });
  });

  it("addSet applique les valeurs par défaut sur un exercice vide", () => {
    const sets = setsOf(expectOk(addSet(workoutOf(ex("a")), "a", "s1", T1)));
    expect(sets).toEqual([{ id: "s1", ...DEFAULT_SET, done: false }]);
  });

  it("duplicateSet insère la copie juste après la source, non cochée", () => {
    const base = workoutOf(
      createExercise({
        id: "a",
        now: T0,
        exercise: { name: "a" },
        sets: [
          createSet("s1", { reps: 8, weight: 60, done: true }),
          createSet("s2", { reps: 5, weight: 70 }),
        ],
      }),
    );
    const sets = setsOf(expectOk(duplicateSet(base, "a", "s1", "copie", T1)));
    expect(sets.map((s) => s.id)).toEqual(["s1", "copie", "s2"]);
    expect(sets[1]).toMatchObject({ reps: 8, weight: 60, done: false });
    expect(sets[0]?.done).toBe(true);
  });

  it("updateSet modifie une série", () => {
    const base = workoutOf(ex("a", ["s1"]));
    const sets = setsOf(expectOk(updateSet(base, "a", "s1", { reps: 10, done: true }, T1)));
    expect(sets[0]).toMatchObject({ reps: 10, weight: 60, done: true });
  });

  it("updateSet refuse des valeurs invalides", () => {
    const base = workoutOf(ex("a", ["s1"]));
    expect(issueCodes(updateSet(base, "a", "s1", { reps: -2 }, T1))).toEqual(["set-invalid"]);
  });

  it("removeSet retire une série", () => {
    const base = workoutOf(ex("a", ["s1", "s2"]));
    expect(setsOf(expectOk(removeSet(base, "a", "s1", T1))).map((s) => s.id)).toEqual(["s2"]);
  });

  it("signale une série ou un exercice introuvable", () => {
    const base = workoutOf(ex("a", ["s1"]), rest("r"), ex("b"));
    expect(issueCodes(removeSet(base, "a", "absente", T1))).toEqual(["set-not-found"]);
    expect(issueCodes(duplicateSet(base, "a", "absente", "x", T1))).toEqual(["set-not-found"]);
    expect(issueCodes(updateSet(base, "a", "absente", { reps: 1 }, T1))).toEqual(["set-not-found"]);
    expect(issueCodes(addSet(base, "r", "x", T1))).toEqual(["item-not-found"]);
  });
});

describe("finishWorkout et reopenWorkout", () => {
  it("termine la séance et met updatedAt à jour", () => {
    const after = finishWorkout(workoutOf(ex("a")), T1);
    expect(after).toMatchObject({ endedAt: T1, updatedAt: T1 });
  });

  it("ne change pas l'instant de fin d'une séance déjà terminée", () => {
    const finished = finishWorkout(workoutOf(ex("a")), T1);
    expect(finishWorkout(finished, "2026-10-07T13:00:00.000Z")).toBe(finished);
  });

  it("reprend une séance terminée, et laisse une séance en cours intacte", () => {
    const running = workoutOf(ex("a"));
    expect(reopenWorkout(running, T1)).toBe(running);
    const reopened = reopenWorkout(finishWorkout(running, T1), "2026-10-07T13:00:00.000Z");
    expect(reopened).toMatchObject({ endedAt: null, updatedAt: "2026-10-07T13:00:00.000Z" });
  });
});

describe("moveExercise", () => {
  it("réordonne les exercices sans déplacer les pauses", () => {
    const w = workoutOf(ex("a"), rest("r1"), ex("b"), rest("r2"), ex("c"));
    expect(ids(expectOk(moveExercise(w, "c", 0, T1)))).toEqual(["c", "r1", "a", "r2", "b"]);
    expect(ids(expectOk(moveExercise(w, "a", 2, T1)))).toEqual(["b", "r1", "c", "r2", "a"]);
    expect(ids(expectOk(moveExercise(w, "b", 1, T1)))).toEqual(ids(w));
  });

  it("met updatedAt à jour, et refuse un exercice ou une position inconnus", () => {
    const w = workoutOf(ex("a"), ex("b"));
    expect(expectOk(moveExercise(w, "b", 0, T1)).updatedAt).toBe(T1);
    expect(issueCodes(moveExercise(w, "zzz", 0, T1))).toEqual(["item-not-found"]);
    expect(issueCodes(moveExercise(w, "a", 2, T1))).toEqual(["item-not-found"]);
    expect(issueCodes(moveExercise(w, "a", -1, T1))).toEqual(["item-not-found"]);
  });
});

describe("moveSet", () => {
  const setIds = (workout: Workout) =>
    (workout.items[0] as Extract<WorkoutItem, { type: "exercise" }>).sets.map((s) => s.id);

  it("déplace une série avec ses réglages, les autres gardent leur ordre", () => {
    const w = workoutOf(ex("a", ["s1", "s2", "s3"]));
    expect(setIds(expectOk(moveSet(w, "a", "s3", 0, T1)))).toEqual(["s3", "s1", "s2"]);
    expect(setIds(expectOk(moveSet(w, "a", "s1", 2, T1)))).toEqual(["s2", "s3", "s1"]);
    const withRest = updateSet(w, "a", "s2", { restSec: 45 }, T0);
    const moved = expectOk(moveSet(expectOk(withRest), "a", "s2", 0, T1));
    expect((moved.items[0] as Extract<WorkoutItem, { type: "exercise" }>).sets[0]).toMatchObject({
      id: "s2",
      restSec: 45,
    });
  });

  it("refuse une série ou une position inconnues", () => {
    const w = workoutOf(ex("a", ["s1", "s2"]));
    expect(issueCodes(moveSet(w, "a", "zzz", 0, T1))).toEqual(["set-not-found"]);
    expect(issueCodes(moveSet(w, "a", "s1", 2, T1))).toEqual(["set-not-found"]);
  });
});

describe("modèles de séance", () => {
  const T2 = "2026-10-08T08:00:00.000Z";
  const counter = () => {
    let n = 0;
    return () => `id-${++n}`;
  };
  const executed = (): Workout => {
    const a = createExercise({
      id: "a",
      now: T0,
      exercise: { name: "Squat", equipment: "Barre" },
      sets: [
        createSet("s1", { reps: 5, weight: 100, done: true, restSec: 120 }),
        createSet("s2", { reps: 5, weight: 100, done: true, multiplier: 2, label: "Lourd" }),
      ],
    });
    const base = workoutOf(a, rest("r"), ex("b", ["s3"]));
    return { ...base, name: "Jambes", notes: "Bonne forme", endedAt: T1 };
  };

  it("garde la structure et retire tout l'état d'exécution", () => {
    const template = createTemplate({
      workout: executed(),
      id: "tpl",
      name: " Jambes A ",
      now: T2,
      uuid: counter(),
    });
    expect(template).toMatchObject({
      id: "tpl",
      name: "Jambes A",
      template: true,
      endedAt: null,
      deletedAt: null,
      createdAt: T2,
      updatedAt: T2,
    });
    expect(template.notes).toBeUndefined();
    expect(template.items.map((i) => i.type)).toEqual(["exercise", "rest", "exercise"]);
    const squat = template.items[0];
    if (squat?.type !== "exercise") throw new Error("exercice attendu");
    expect(squat.exercise).toEqual({ name: "Squat", equipment: "Barre" });
    expect(squat.sets.map((s) => s.done)).toEqual([false, false]);
    expect(squat.sets[0]).toMatchObject({ reps: 5, weight: 100, restSec: 120 });
    expect(squat.sets[1]).toMatchObject({ multiplier: 2, label: "Lourd" });
    expect(squat.createdAt).toBe(T2);
  });

  it("donne de nouveaux identifiants, sans toucher à la séance d'origine", () => {
    const source = executed();
    const before = JSON.stringify(source);
    const template = createTemplate({
      workout: source,
      id: "tpl",
      name: "X",
      now: T2,
      uuid: counter(),
    });
    const ids = template.items.flatMap((i) => [
      i.id,
      ...(i.type === "exercise" ? i.sets.map((s) => s.id) : []),
    ]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain("a");
    expect(JSON.stringify(source)).toBe(before);
  });

  it("crée un modèle vide, sans séance d'origine", () => {
    expect(
      createEmptyTemplate({ id: "tpl", date: "2026-10-09", name: " Routine 1 ", now: T2 }),
    ).toEqual({
      id: "tpl",
      date: "2026-10-09",
      name: "Routine 1",
      template: true,
      endedAt: null,
      items: [],
      createdAt: T2,
      updatedAt: T2,
      deletedAt: null,
    });
  });

  it("un libellé vide retire le nom du modèle", () => {
    expect(
      createTemplate({ workout: executed(), id: "t", name: "  ", now: T2, uuid: counter() }).name,
    ).toBeUndefined();
  });

  it("initialise une séance en cours depuis un modèle, qui reste inchangé", () => {
    const template = createTemplate({
      workout: executed(),
      id: "tpl",
      name: "Jambes A",
      now: T2,
      uuid: counter(),
    });
    const before = JSON.stringify(template);
    const session = createWorkoutFromTemplate({
      template,
      id: "new",
      date: "2026-10-09",
      now: T2,
      uuid: (() => {
        const next = counter();
        return () => `session-${next()}`;
      })(),
    });
    expect(session).toMatchObject({
      id: "new",
      date: "2026-10-09",
      name: "Jambes A",
      endedAt: null,
    });
    expect(session.template).toBeUndefined();
    expect(session.templateId).toBe("tpl");
    expect(session.items.map((i) => i.type)).toEqual(["exercise", "rest", "exercise"]);
    expect(session.items[0]?.id).not.toBe(template.items[0]?.id);
    expect(JSON.stringify(template)).toBe(before);
    // Une séance issue d'un modèle se modifie comme n'importe quelle séance.
    expect(
      updateSet(
        session,
        session.items[0]!.id,
        (session.items[0] as { sets: { id: string }[] }).sets[0]!.id,
        { done: true },
        T2,
      ).ok,
    ).toBe(true);
  });

  it("un modèle ne porte pas de modèle d'origine, même enregistré depuis une séance liée", () => {
    const linked = { ...executed(), templateId: "tpl-origine" };
    const template = createTemplate({
      workout: linked,
      id: "t",
      name: "X",
      now: T2,
      uuid: counter(),
    });
    expect(template.templateId).toBeUndefined();
  });

  describe("mise à jour d'un modèle depuis une séance (ADR 0047)", () => {
    const T3 = "2026-10-10T09:00:00.000Z";
    const original = () =>
      createTemplate({
        workout: workoutOf(ex("x", ["sx"])),
        id: "tpl",
        name: "Jambes A",
        now: T2,
        uuid: counter(),
      });

    it("remplace la structure et garde l'identité du modèle", () => {
      const template = original();
      const updated = updateTemplateFromWorkout({
        template,
        workout: executed(),
        now: T3,
        uuid: counter(),
      });
      expect(updated).toMatchObject({
        id: "tpl",
        name: "Jambes A",
        date: template.date,
        template: true,
        endedAt: null,
        deletedAt: null,
        createdAt: T2,
        updatedAt: T3,
      });
      expect(updated.notes).toBeUndefined();
      expect(updated.items.map((i) => i.type)).toEqual(["exercise", "rest", "exercise"]);
      const squat = updated.items[0];
      if (squat?.type !== "exercise") throw new Error("exercice attendu");
      expect(squat.exercise).toEqual({ name: "Squat", equipment: "Barre" });
      expect(squat.sets.map((s) => s.done)).toEqual([false, false]);
      expect(squat.sets[1]).toMatchObject({ reps: 5, weight: 100, multiplier: 2, label: "Lourd" });
      expect(squat.createdAt).toBe(T3);
    });

    it("garde le nom du modèle, même si la séance a été renommée", () => {
      const updated = updateTemplateFromWorkout({
        template: original(),
        workout: { ...executed(), name: "Jambes du mardi" },
        now: T3,
        uuid: counter(),
      });
      expect(updated.name).toBe("Jambes A");
    });

    it("donne de nouveaux identifiants, sans toucher à la séance ni à l'ancien modèle", () => {
      const source = executed();
      const template = original();
      const before = { source: JSON.stringify(source), template: JSON.stringify(template) };
      const updated = updateTemplateFromWorkout({
        template,
        workout: source,
        now: T3,
        uuid: (() => {
          const next = counter();
          return () => `maj-${next()}`;
        })(),
      });
      const ids = updated.items.flatMap((i) => [
        i.id,
        ...(i.type === "exercise" ? i.sets.map((s) => s.id) : []),
      ]);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.every((id) => id.startsWith("maj-"))).toBe(true);
      expect(JSON.stringify(source)).toBe(before.source);
      expect(JSON.stringify(template)).toBe(before.template);
    });
  });
});

describe("séance terminée", () => {
  const finished = () => finishWorkout(workoutOf(ex("a", ["s1"]), rest("r"), ex("b")), T1);

  it("refuse toute modification du contenu", () => {
    const w = finished();
    const results = [
      addExercise(w, ex("c"), T1),
      insertRestAfter(w, "b", rest("r2"), T1),
      updateRestDuration(w, "r", 60, T1),
      removeRest(w, "r", T1),
      removeExercise(w, "a", T1),
      moveItem(w, "a", 2, T1),
      moveExercise(w, "a", 1, T1),
      moveSet(w, "a", "s1", 0, T1),
      updateExerciseRef(w, "a", { name: "X" }, T1),
      addSet(w, "a", "s2", T1),
      addSetWith(w, "a", "s2", {}, false, T1),
      duplicateSet(w, "a", "s1", "s2", T1),
      updateSet(w, "a", "s1", { done: true }, T1),
      setExerciseMultiplier(w, "a", 2, T1),
      removeSet(w, "a", "s1", T1),
    ];
    for (const result of results) expect(issueCodes(result)).toEqual(["workout-ended"]);
  });

  it("garde le libellé, la date et la reprise possibles", () => {
    const w = finished();
    expect(updateWorkoutInfo(w, { name: "Jambes", date: w.date }, T1).name).toBe("Jambes");
    expect(
      expectOk(updateSet(reopenWorkout(w, T1), "a", "s1", { done: true }, T1)).items,
    ).toBeTruthy();
  });
});

describe("setExerciseMultiplier", () => {
  const base = workoutOf(ex("a", ["s1", "s2"]), rest("r"), ex("b", ["s3"]));

  it("applique le ×2 à toutes les séries de l'exercice seulement", () => {
    const after = expectOk(setExerciseMultiplier(base, "a", 2, T1));
    const [first, , second] = after.items;
    if (first?.type !== "exercise" || second?.type !== "exercise") throw new Error("fixture");
    expect(first.sets.map((s) => s.multiplier)).toEqual([2, 2]);
    expect(second.sets.map((s) => s.multiplier)).toEqual([1]);
  });

  it("revient à ×1", () => {
    const doubled = expectOk(setExerciseMultiplier(base, "a", 2, T1));
    const item = expectOk(setExerciseMultiplier(doubled, "a", 1, T1)).items[0];
    expect(item?.type === "exercise" && item.sets.map((s) => s.multiplier)).toEqual([1, 1]);
  });

  it("refuse un identifiant qui n'est pas un exercice", () => {
    expect(issueCodes(setExerciseMultiplier(base, "r", 2, T1))).toEqual(["item-not-found"]);
  });
});

describe("updateWorkoutInfo", () => {
  const base = workoutOf(ex("a"));

  it("change le libellé et le jour, et met updatedAt à jour", () => {
    const after = updateWorkoutInfo(base, { name: " Pecs ", date: "2026-09-30" }, T1);
    expect(after).toMatchObject({ name: "Pecs", date: "2026-09-30", updatedAt: T1 });
  });

  it("un libellé vide retire le nom", () => {
    const named = updateWorkoutInfo(base, { name: "Pecs", date: base.date }, T1);
    expect(updateWorkoutInfo(named, { name: "  ", date: base.date }, T1).name).toBeUndefined();
  });

  it("laisse la séance intacte si rien ne change ou si la date n'existe pas", () => {
    expect(updateWorkoutInfo(base, { name: "", date: base.date }, T1)).toBe(base);
    expect(updateWorkoutInfo(base, { name: "x", date: "2026-02-31" }, T1)).toBe(base);
    expect(updateWorkoutInfo(base, { name: "x", date: "" }, T1)).toBe(base);
  });
});

describe("isValidDate", () => {
  it("n'accepte que les jours qui existent", () => {
    expect(isValidDate("2026-10-07")).toBe(true);
    expect(isValidDate("2028-02-29")).toBe(true);
    expect(isValidDate("2026-02-29")).toBe(false);
    expect(isValidDate("07/10/2026")).toBe(false);
  });
});
