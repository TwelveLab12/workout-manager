import "fake-indexeddb/auto";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  addExercise,
  createExercise,
  createRest,
  createSet,
  createWorkout,
  finishWorkout,
  insertRestAfter,
  removeExercise,
  updateSet,
} from "@/domain/operations";
import type { Workout } from "@/domain/workout";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { useWorkoutSession, type Change } from "./use-workout-session";

const databases: WorkoutDatabase[] = [];
function setup() {
  const db = new WorkoutDatabase(crypto.randomUUID());
  databases.push(db);
  return new DexieWorkoutRepository(db);
}
afterEach(async () => {
  cleanup();
  for (const db of databases.splice(0)) {
    // Une lecture passe après les écritures en cours : aucune ne finit après la fin du fichier.
    await db.workouts.count();
    db.close();
  }
});

// 7 octobre 2026, 14 h 00 en heure locale.
const NOW = new Date(2026, 9, 7, 14, 0, 0);
const clock = () => NOW;
const T0 = "2026-10-07T12:00:00.000Z";

const uuid = () => crypto.randomUUID();
const exercise = (name: string, sets = 1) =>
  createExercise({
    id: uuid(),
    now: T0,
    exercise: { name },
    sets: Array.from({ length: sets }, () => createSet(uuid())),
  });

function seeded(over: Partial<Workout> = {}): Workout {
  return { ...createWorkout({ id: uuid(), date: "2026-10-07", now: T0 }), ...over };
}

function render(repository: DexieWorkoutRepository, workoutId: string | null = null) {
  return renderHook(() => useWorkoutSession({ repository, workoutId, clock }));
}

async function ready(hook: ReturnType<typeof render>) {
  await waitFor(() => expect(hook.result.current.state.status).toBe("ready"));
  const { state } = hook.result.current;
  if (state.status !== "ready") throw new Error("pas prête");
  return state;
}
const current = (hook: ReturnType<typeof render>) => {
  const { state } = hook.result.current;
  if (state.status !== "ready") throw new Error("pas prête");
  return state;
};

describe("useWorkoutSession : chargement", () => {
  it("ouvre une séance neuve du jour sans l'enregistrer tant qu'on n'a rien changé", async () => {
    const repository = setup();
    const hook = render(repository);
    const state = await ready(hook);
    expect(state.workout).toMatchObject({ date: "2026-10-07", items: [], endedAt: null });
    expect(state.version).toBe(0);
    expect(await repository.list()).toEqual([]);
  });

  it("reprend la séance du jour non terminée", async () => {
    const repository = setup();
    const running = seeded({ items: [exercise("Squat")] });
    await repository.save(running);
    const state = await ready(render(repository));
    expect(state.workout.id).toBe(running.id);
  });

  it("choisit la plus récente quand il y en a plusieurs, et ignore celles d'un autre jour", async () => {
    const repository = setup();
    const older = seeded({ createdAt: "2026-10-07T07:00:00.000Z" });
    const newer = seeded({ createdAt: "2026-10-07T11:00:00.000Z" });
    const yesterday = seeded({
      date: "2026-10-06",
      createdAt: "2026-10-07T13:00:00.000Z",
      updatedAt: "2026-10-06T13:00:00.000Z",
    });
    for (const w of [older, newer, yesterday]) await repository.save(w);
    expect((await ready(render(repository))).workout.id).toBe(newer.id);
  });

  it("reprend la séance en cours dont on a changé la date, après un rechargement", async () => {
    const repository = setup();
    const moved = seeded({ date: "2026-10-01", items: [exercise("Squat")] });
    await repository.save(moved);
    expect((await ready(render(repository))).workout.id).toBe(moved.id);
  });

  it("ne reprend pas une séance non terminée oubliée depuis la veille", async () => {
    const repository = setup();
    const forgotten = seeded({
      date: "2026-10-06",
      createdAt: "2026-10-06T10:00:00.000Z",
      updatedAt: "2026-10-06T11:00:00.000Z",
    });
    await repository.save(forgotten);
    const state = await ready(render(repository));
    expect(state.workout.id).not.toBe(forgotten.id);
  });

  it("ne prend jamais un modèle pour la séance du jour", async () => {
    const repository = setup();
    const model = seeded({ template: true, items: [exercise("Squat")] });
    await repository.save(model);
    const state = await ready(render(repository));
    expect(state.workout.id).not.toBe(model.id);
    expect(state.workout.template).toBeUndefined();
    // Mais on l'ouvre pour le modifier par son identifiant.
    expect((await ready(render(repository, model.id))).workout.id).toBe(model.id);
  });

  it("ouvre une nouvelle séance quand celle du jour est terminée", async () => {
    const repository = setup();
    const finished = finishWorkout(seeded(), T0);
    await repository.save(finished);
    const state = await ready(render(repository));
    expect(state.workout.id).not.toBe(finished.id);
    expect(state.workout.endedAt).toBeNull();
  });

  it("ouvre la séance demandée par son identifiant, terminée ou non", async () => {
    const repository = setup();
    const finished = finishWorkout(seeded({ date: "2026-09-30" }), T0);
    await repository.save(finished);
    expect((await ready(render(repository, finished.id))).workout).toEqual(finished);
  });

  it("signale une séance introuvable ou supprimée", async () => {
    const repository = setup();
    const deleted = seeded();
    await repository.save(deleted);
    await repository.delete(deleted.id, T0);
    for (const id of [uuid(), deleted.id]) {
      const hook = render(repository, id);
      await waitFor(() => expect(hook.result.current.state.status).toBe("not-found"));
    }
  });

  it("signale une erreur de lecture", async () => {
    const repository = setup();
    repository.list = () => Promise.reject(new Error("IndexedDB indisponible"));
    const hook = render(repository);
    await waitFor(() => expect(hook.result.current.state.status).toBe("error"));
  });
});

describe("useWorkoutSession : routine neuve", () => {
  const renderNew = (repository: DexieWorkoutRepository, workoutId: string) =>
    renderHook(() => useWorkoutSession({ repository, workoutId, newTemplate: true, clock }));

  it("ouvre une routine vide sous l'identifiant demandé, nommée, sans l'enregistrer", async () => {
    const repository = setup();
    await repository.save(seeded({ template: true, name: "Push" }));
    await repository.save(seeded({ name: "Séance" }));
    const id = uuid();
    const state = await ready(renderNew(repository, id));
    expect(state.workout).toMatchObject({
      id,
      name: "Routine 2",
      template: true,
      date: "2026-10-07",
      items: [],
    });
    expect(state.version).toBe(0);
    expect(await repository.get(id)).toBeUndefined();
  });

  it("l'enregistre au premier changement, puis la même adresse la rouvre", async () => {
    const repository = setup();
    const id = uuid();
    const hook = renderNew(repository, id);
    await ready(hook);
    act(() =>
      hook.result.current.apply((w) => addExercise(w, exercise("Squat"), NOW.toISOString())),
    );
    await waitFor(async () => expect(await repository.get(id)).toBeDefined());
    expect(await repository.get(id)).toMatchObject({ name: "Routine 1", template: true });

    const reopened = await ready(renderNew(repository, id));
    expect(reopened.workout.items).toHaveLength(1);
  });

  it("sans le drapeau, un identifiant inconnu reste introuvable", async () => {
    const hook = render(setup(), uuid());
    await waitFor(() => expect(hook.result.current.state.status).toBe("not-found"));
  });
});

describe("useWorkoutSession : changements", () => {
  const add =
    (item: ReturnType<typeof exercise>): Change =>
    (w) =>
      addExercise(w, item, NOW.toISOString());

  it("applique un changement et l'enregistre au premier changement seulement", async () => {
    const repository = setup();
    const hook = render(repository);
    await ready(hook);
    const squat = exercise("Squat");
    act(() => hook.result.current.apply(add(squat)));

    expect(current(hook).workout.items.map((i) => i.id)).toEqual([squat.id]);
    expect(current(hook).version).toBe(1);
    await waitFor(async () => expect(await repository.list()).toHaveLength(1));
    expect((await repository.list())[0]?.items).toHaveLength(1);
  });

  it("garde l'ordre des écritures quand les changements s'enchaînent", async () => {
    const repository = setup();
    const hook = render(repository);
    await ready(hook);
    const items = ["A", "B", "C", "D", "E"].map((name) => exercise(name));
    act(() => {
      for (const item of items) hook.result.current.apply(add(item));
    });
    await waitFor(async () => {
      const [stored] = await repository.list();
      expect(stored?.items.map((i) => i.id)).toEqual(items.map((i) => i.id));
    });
    expect(hook.result.current.saveError).toBe(false);
  });

  it("refuse un changement qui violerait la règle des pauses, sans rien écrire", async () => {
    const repository = setup();
    const a = exercise("A");
    await repository.save(seeded({ items: [a] }));
    const hook = render(repository);
    await ready(hook);

    act(() =>
      hook.result.current.apply((w) =>
        insertRestAfter(w, a.id, createRest({ id: uuid(), now: T0, durationSec: 60 }), T0),
      ),
    );
    const state = current(hook);
    expect(state.rejected?.map((i) => i.code)).toEqual(["rest-last"]);
    expect(state.workout.items).toHaveLength(1);
    expect(state.version).toBe(0);

    act(() => hook.result.current.apply(add(exercise("B"))));
    expect(current(hook).rejected).toBeNull();
  });

  it("accepte un changement qui renvoie directement une séance (fin de séance)", async () => {
    const repository = setup();
    const hook = render(repository);
    await ready(hook);
    act(() => hook.result.current.apply((w) => finishWorkout(w, NOW.toISOString())));
    expect(current(hook).workout.endedAt).toBe(NOW.toISOString());
  });

  it("signale un échec d'écriture, puis l'efface à l'écriture suivante réussie", async () => {
    const repository = setup();
    const save = repository.save.bind(repository);
    let fail = true;
    repository.save = (w) => (fail ? Promise.reject(new Error("quota")) : save(w));
    const hook = render(repository);
    await ready(hook);

    act(() => hook.result.current.apply(add(exercise("A"))));
    await waitFor(() => expect(hook.result.current.saveError).toBe(true));

    fail = false;
    act(() => hook.result.current.apply(add(exercise("B"))));
    await waitFor(() => expect(hook.result.current.saveError).toBe(false));
    await waitFor(async () => expect((await repository.list())[0]?.items).toHaveLength(2));
  });
});

describe("useWorkoutSession : horloge", () => {
  it("donne l'heure de l'horloge injectée, celle qui date aussi les séances neuves", async () => {
    const hook = render(setup());
    const state = await ready(hook);
    expect(hook.result.current.now()).toBe(NOW.toISOString());
    expect(state.workout.createdAt).toBe(NOW.toISOString());
  });
});

describe("useWorkoutSession : annulation", () => {
  async function withTwoExercises() {
    const repository = setup();
    const [a, b] = [exercise("A"), exercise("B")];
    await repository.save(
      seeded({ items: [a, createRest({ id: uuid(), now: T0, durationSec: 60 }), b] }),
    );
    const hook = render(repository);
    await ready(hook);
    return { repository, hook, a, b };
  }

  it("restaure la séance d'avant et enregistre la restauration", async () => {
    const { repository, hook, a } = await withTwoExercises();
    act(() =>
      hook.result.current.apply(
        (w) => removeExercise(w, a.id, NOW.toISOString()),
        "Exercice supprimé",
      ),
    );
    expect(current(hook).workout.items).toHaveLength(1);
    expect(current(hook).undo?.message).toBe("Exercice supprimé");

    act(() => hook.result.current.undo());
    expect(current(hook).workout.items).toHaveLength(3);
    expect(current(hook).undo).toBeNull();
    expect(current(hook).workout.updatedAt).toBe(NOW.toISOString());
    await waitFor(async () => expect((await repository.list())[0]?.items).toHaveLength(3));
  });

  it("ne propose plus l'annulation après un changement plus récent", async () => {
    const { repository, hook, a, b } = await withTwoExercises();
    act(() =>
      hook.result.current.apply(
        (w) => removeExercise(w, a.id, NOW.toISOString()),
        "Exercice supprimé",
      ),
    );
    act(() =>
      hook.result.current.apply((w) =>
        updateSet(w, b.id, b.sets[0]?.id ?? "", { reps: 12 }, NOW.toISOString()),
      ),
    );
    expect(current(hook).undo).toBeNull();
    act(() => hook.result.current.undo());
    expect(current(hook).workout.items).toHaveLength(1);
    // Deux écritures enchaînées : attendre la seconde, qui ne démarre qu'après la première.
    await waitFor(async () => {
      const [stored] = await repository.list();
      expect(stored?.items).toMatchObject([{ id: b.id, sets: [{ reps: 12 }] }]);
    });
  });

  it("peut fermer la proposition d'annulation", async () => {
    const { hook, a } = await withTwoExercises();
    act(() =>
      hook.result.current.apply(
        (w) => removeExercise(w, a.id, NOW.toISOString()),
        "Exercice supprimé",
      ),
    );
    act(() => hook.result.current.dismissUndo());
    expect(current(hook).undo).toBeNull();
  });
});
