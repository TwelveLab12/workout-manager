import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, describe, expect, it } from "vitest";
import {
  addExercise,
  createExercise,
  createRest,
  createSet,
  createWorkout,
  insertRestAfter,
} from "@/domain/operations";
import type { Workout } from "@/domain/workout";
import { DexieWorkoutRepository, WorkoutDatabase } from "./dexie-workout-repository";
import { InvalidWorkoutError } from "./workout-repository";

const T0 = "2026-10-07T12:00:00.000Z";
const T1 = "2026-10-07T12:05:00.000Z";
const T2 = "2026-10-07T12:10:00.000Z";

const databases: WorkoutDatabase[] = [];
function setup(name: string = crypto.randomUUID()) {
  const db = new WorkoutDatabase(name);
  databases.push(db);
  return { db, repository: new DexieWorkoutRepository(db), name };
}
afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

function workout(overrides: Partial<Workout> = {}): Workout {
  return {
    ...createWorkout({ id: crypto.randomUUID(), date: "2026-10-07", now: T0 }),
    ...overrides,
  };
}

function fullWorkout(): Workout {
  const squat = createExercise({
    id: crypto.randomUUID(),
    now: T0,
    exercise: { name: "Squat", equipment: "Barre" },
    sets: [createSet(crypto.randomUUID(), { reps: 5, weight: 100, multiplier: 2 })],
  });
  const row = createExercise({ id: crypto.randomUUID(), now: T0, exercise: { name: "Tirage" } });
  let result = addExercise(workout(), squat, T0);
  if (!result.ok) throw new Error("fixture");
  result = addExercise(result.workout, row, T0);
  if (!result.ok) throw new Error("fixture");
  result = insertRestAfter(
    result.workout,
    squat.id,
    createRest({ id: crypto.randomUUID(), now: T0, durationSec: 90 }),
    T0,
  );
  if (!result.ok) throw new Error("fixture");
  return result.workout;
}

describe("DexieWorkoutRepository : lecture et écriture", () => {
  it("restitue à l'identique une séance enregistrée, éléments et séries compris", async () => {
    const { repository } = setup();
    const saved = fullWorkout();
    await repository.save(saved);
    expect(await repository.get(saved.id)).toEqual(saved);
  });

  it("renvoie undefined pour une séance inconnue", async () => {
    const { repository } = setup();
    expect(await repository.get(crypto.randomUUID())).toBeUndefined();
  });

  it("remplace la séance quand on l'enregistre une seconde fois", async () => {
    const { repository } = setup();
    const original = workout({ name: "Avant" });
    await repository.save(original);
    await repository.save({ ...original, name: "Après", updatedAt: T1 });
    expect((await repository.get(original.id))?.name).toBe("Après");
    expect(await repository.list()).toHaveLength(1);
  });

  it("garde les données quand le repository est recréé sur la même base (rechargement)", async () => {
    const first = setup();
    const saved = fullWorkout();
    await first.repository.save(saved);
    first.db.close();

    const reopened = setup(first.name);
    expect(await reopened.repository.get(saved.id)).toEqual(saved);
  });
});

describe("DexieWorkoutRepository : list", () => {
  it("trie de la date la plus récente à la plus ancienne, puis par création", async () => {
    const { repository } = setup();
    const old = workout({ date: "2026-10-01" });
    const morning = workout({ date: "2026-10-07", createdAt: "2026-10-07T07:00:00.000Z" });
    const evening = workout({ date: "2026-10-07", createdAt: "2026-10-07T19:00:00.000Z" });
    for (const w of [old, morning, evening]) await repository.save(w);
    expect((await repository.list()).map((w) => w.id)).toEqual([evening.id, morning.id, old.id]);
  });

  it("est vide sur une base neuve", async () => {
    expect(await setup().repository.list()).toEqual([]);
  });
});

describe("DexieWorkoutRepository : delete", () => {
  it("masque la séance mais la garde, marquée supprimée, pour la synchro", async () => {
    const { repository, db } = setup();
    const saved = workout();
    await repository.save(saved);
    await repository.delete(saved.id, T1);

    expect(await repository.get(saved.id)).toBeUndefined();
    expect(await repository.list()).toEqual([]);
    expect(await db.workouts.get(saved.id)).toMatchObject({ deletedAt: T1, updatedAt: T1 });
  });

  it("ne fait rien pour une séance inconnue", async () => {
    const { repository, db } = setup();
    await repository.delete(crypto.randomUUID(), T1);
    expect(await db.workouts.count()).toBe(0);
  });

  it("ne modifie pas la date de suppression d'une séance déjà supprimée", async () => {
    const { repository, db } = setup();
    const saved = workout();
    await repository.save(saved);
    await repository.delete(saved.id, T1);
    await repository.delete(saved.id, T2);
    expect(await db.workouts.get(saved.id)).toMatchObject({ deletedAt: T1, updatedAt: T1 });
  });
});

describe("DexieWorkoutRepository : séance invalide", () => {
  const withRestFirst = () =>
    workout({
      items: [
        createRest({ id: crypto.randomUUID(), now: T0, durationSec: 60 }),
        createExercise({ id: crypto.randomUUID(), now: T0, exercise: { name: "Squat" } }),
      ],
    });

  it("refuse d'enregistrer une pause en premier et n'écrit rien", async () => {
    const { repository, db } = setup();
    const invalid = withRestFirst();
    const failure = await repository.save(invalid).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(InvalidWorkoutError);
    expect((failure as InvalidWorkoutError).issues.map((i) => i.code)).toEqual(["rest-first"]);
    expect(await db.workouts.count()).toBe(0);
  });

  it("refuse aussi via saveIfNewer", async () => {
    const { repository, db } = setup();
    await expect(repository.saveIfNewer(withRestFirst())).rejects.toBeInstanceOf(
      InvalidWorkoutError,
    );
    expect(await db.workouts.count()).toBe(0);
  });
});

describe("DexieWorkoutRepository : saveIfNewer", () => {
  it("ajoute une séance inconnue", async () => {
    const { repository } = setup();
    const incoming = workout();
    expect(await repository.saveIfNewer(incoming)).toBe("added");
    expect(await repository.get(incoming.id)).toEqual(incoming);
  });

  it("remplace une séance plus ancienne", async () => {
    const { repository } = setup();
    const stored = workout({ name: "Ancienne" });
    await repository.save(stored);
    expect(await repository.saveIfNewer({ ...stored, name: "Récente", updatedAt: T1 })).toBe(
      "updated",
    );
    expect((await repository.get(stored.id))?.name).toBe("Récente");
  });

  it("garde la séance stockée quand l'entrante est plus ancienne ou égale", async () => {
    const { repository } = setup();
    const stored = workout({ name: "Stockée", updatedAt: T1 });
    await repository.save(stored);
    expect(await repository.saveIfNewer({ ...stored, name: "Vieille", updatedAt: T0 })).toBe(
      "skipped",
    );
    expect(await repository.saveIfNewer({ ...stored, name: "Égale" })).toBe("skipped");
    expect((await repository.get(stored.id))?.name).toBe("Stockée");
  });

  it("compare les instants même si les précisions diffèrent", async () => {
    const { repository } = setup();
    const stored = workout({ updatedAt: "2026-10-07T12:00:00.500Z" });
    await repository.save(stored);
    // 12:00:00Z est antérieur à 12:00:00.500Z, bien que « Z » se trie après « . » en texte.
    expect(await repository.saveIfNewer({ ...stored, updatedAt: "2026-10-07T12:00:00Z" })).toBe(
      "skipped",
    );
  });

  it("ressuscite une séance supprimée quand l'entrante est plus récente que la suppression", async () => {
    const { repository } = setup();
    const stored = workout();
    await repository.save(stored);
    await repository.delete(stored.id, T1);
    expect(await repository.saveIfNewer({ ...stored, name: "Revenue", updatedAt: T2 })).toBe(
      "updated",
    );
    expect((await repository.get(stored.id))?.name).toBe("Revenue");
  });

  it("n'écrase pas une suppression plus récente que l'entrante", async () => {
    const { repository } = setup();
    const stored = workout();
    await repository.save(stored);
    await repository.delete(stored.id, T2);
    expect(await repository.saveIfNewer({ ...stored, updatedAt: T1 })).toBe("skipped");
    expect(await repository.get(stored.id)).toBeUndefined();
  });
});

describe("DexieWorkoutRepository : abonnement aux écritures", () => {
  const counter = (repository: DexieWorkoutRepository) => {
    let count = 0;
    const unsubscribe = repository.subscribe(() => (count += 1));
    return { count: () => count, unsubscribe };
  };

  it("prévient après un enregistrement et après une suppression", async () => {
    const { repository } = setup();
    const events = counter(repository);
    const saved = workout();
    await repository.save(saved);
    expect(events.count()).toBe(1);
    await repository.delete(saved.id, T1);
    expect(events.count()).toBe(2);
  });

  it("prévient quand une séance importée ou reçue est écrite, pas quand elle est ignorée", async () => {
    const { repository } = setup();
    const events = counter(repository);
    const stored = workout({ updatedAt: T1 });
    await repository.saveIfNewer(stored);
    expect(events.count()).toBe(1);
    await repository.saveIfNewer({ ...stored, updatedAt: T0 });
    expect(events.count()).toBe(1);
    await repository.saveIfNewer({ ...stored, updatedAt: T2 });
    expect(events.count()).toBe(2);
  });

  it("ne prévient pas pour la suppression d'une séance inconnue ou déjà supprimée", async () => {
    const { repository } = setup();
    const saved = workout();
    await repository.save(saved);
    await repository.delete(saved.id, T1);
    const events = counter(repository);
    await repository.delete(saved.id, T2);
    await repository.delete(crypto.randomUUID(), T2);
    expect(events.count()).toBe(0);
  });

  it("ne prévient pas quand une séance invalide est refusée", async () => {
    const { repository } = setup();
    const events = counter(repository);
    const invalid = workout({
      items: [createRest({ id: crypto.randomUUID(), now: T0, durationSec: 60 })],
    });
    await expect(repository.save(invalid)).rejects.toBeInstanceOf(InvalidWorkoutError);
    expect(events.count()).toBe(0);
  });

  it("cesse de prévenir après désabonnement", async () => {
    const { repository } = setup();
    const events = counter(repository);
    events.unsubscribe();
    await repository.save(workout());
    expect(events.count()).toBe(0);
  });
});

describe("DexieWorkoutRepository : séances supprimées pour la synchro", () => {
  it("les rend toutes, supprimées comprises, avec leur date de suppression", async () => {
    const { repository } = setup();
    const kept = workout();
    const gone = workout();
    await repository.save(kept);
    await repository.save(gone);
    await repository.delete(gone.id, T1);
    const all = await repository.listAllIncludingDeleted();
    expect(all.map((w) => w.id).sort()).toEqual([kept.id, gone.id].sort());
    expect(all.find((w) => w.id === gone.id)?.deletedAt).toBe(T1);
    expect((await repository.list()).map((w) => w.id)).toEqual([kept.id]);
  });
});

describe("WorkoutDatabase : montée de version", () => {
  it("garde les séances d'une base créée en version 1 et ajoute les tables de synchro et la bibliothèque d'exercices", async () => {
    const name = crypto.randomUUID();
    // La base telle que les versions précédentes de l'application l'ont laissée sur l'appareil.
    const legacy = new Dexie(name);
    legacy.version(1).stores({ workouts: "id, date, updatedAt" });
    const stored = workout({ name: "Écrite en version 1" });
    await legacy.table("workouts").put(stored);
    legacy.close();

    const db = new WorkoutDatabase(name);
    databases.push(db);
    const repository = new DexieWorkoutRepository(db);
    expect(await repository.get(stored.id)).toEqual(stored);
    expect(db.verno).toBe(4);
    expect(await db.exercises.count()).toBe(0);
    await db.syncState.put({ userId: "u", workoutId: stored.id, remoteUpdatedAt: T0 });
    expect(await db.syncState.count()).toBe(1);
    // Les séances restent lisibles et modifiables après la montée de version.
    await repository.save({ ...stored, name: "Modifiée en version 2", updatedAt: T1 });
    expect((await repository.get(stored.id))?.name).toBe("Modifiée en version 2");
  });
});

describe("DexieWorkoutRepository : saveFromServer", () => {
  it("remplace une copie de même date mais de contenu différent (le serveur fait foi)", async () => {
    const { repository } = setup();
    const stored = workout({ name: "Abîmée", updatedAt: T1 });
    await repository.save(stored);
    expect(await repository.saveFromServer({ ...stored, template: true })).toBe("updated");
    expect((await repository.get(stored.id))?.template).toBe(true);
  });

  it("ne touche à rien (ni notification) quand le contenu est identique", async () => {
    const { repository } = setup();
    const stored = workout({ updatedAt: T1 });
    await repository.save(stored);
    let notified = 0;
    repository.subscribe(() => (notified += 1));
    expect(await repository.saveFromServer({ ...stored })).toBe("skipped");
    expect(notified).toBe(0);
  });

  it("garde la copie locale plus récente et remplace une plus ancienne", async () => {
    const { repository } = setup();
    const stored = workout({ name: "Locale", updatedAt: T1 });
    await repository.save(stored);
    expect(await repository.saveFromServer({ ...stored, name: "Vieille", updatedAt: T0 })).toBe(
      "skipped",
    );
    expect(await repository.saveFromServer({ ...stored, name: "Récente", updatedAt: T2 })).toBe(
      "updated",
    );
  });
});
