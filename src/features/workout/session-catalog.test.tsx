import "fake-indexeddb/auto";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLibraryExercise } from "@/domain/exercise-library";
import type { ExerciseItem } from "@/domain/workout";
import { saveEquipment, saveLibraryExercise } from "@/lib/exercise-library/exercise-library-store";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { seedSession } from "@/test/session-fixture";
import { WorkoutScreen } from "./workout-screen";

const holder = vi.hoisted(() => ({ database: undefined as unknown }));
vi.mock("@/lib/repositories/get-workout-repository", () => ({
  getWorkoutRepository: () => new DexieWorkoutRepository(holder.database as WorkoutDatabase),
  getWorkoutDatabase: () => holder.database,
}));

/** Lectures de la bibliothèque qui échouent. */
const unreadable = vi.hoisted(() => new Set<string>());
vi.mock("@/lib/exercise-library/exercise-library-store", async (importOriginal) => {
  const store =
    await importOriginal<typeof import("@/lib/exercise-library/exercise-library-store")>();
  const guard =
    <T,>(name: string, read: (db: WorkoutDatabase) => Promise<T>) =>
    (db: WorkoutDatabase) =>
      unreadable.has(name) ? Promise.reject(new Error("illisible")) : read(db);
  return {
    ...store,
    listLibrary: guard("bibliothèque", store.listLibrary),
    loadGlobalDefaults: guard("réglages", store.loadGlobalDefaults),
    loadEquipment: guard("matériel", store.loadEquipment),
  };
});

let database: WorkoutDatabase;
let repository: DexieWorkoutRepository;

beforeEach(() => {
  database = new WorkoutDatabase(crypto.randomUUID());
  holder.database = database;
  repository = new DexieWorkoutRepository(database);
  window.scrollTo = vi.fn();
});
afterEach(() => {
  cleanup();
  unreadable.clear();
  vi.restoreAllMocks();
  database.close();
});

async function renderSession() {
  await seedSession(repository, [{ name: "Squat", sets: 1 }]);
  render(<WorkoutScreen workoutId={null} repository={repository} />);
  await screen.findByRole("heading", { name: "Squat" });
  return userEvent.setup();
}

const openAdd = async (user: UserEvent) => {
  await user.click(screen.getByRole("button", { name: "+ Exercice" }));
  return screen.findByRole("dialog");
};
const close = async (user: UserEvent) => {
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
};
const library = (exercise: Omit<Parameters<typeof createLibraryExercise>[0], "id" | "now">) =>
  saveLibraryExercise(
    database,
    createLibraryExercise({
      ...exercise,
      id: crypto.randomUUID(),
      now: "2026-10-07T12:00:00.000Z",
    }),
  );
/** L'exercice `name` tel qu'il est enregistré. */
const stored = async (name: string) =>
  (await repository.list())[0]?.items.find(
    (item): item is ExerciseItem => item.type === "exercise" && item.exercise.name === name,
  );

describe("lecture du catalogue", () => {
  it("repart du chargement à chaque ouverture", async () => {
    const user = await renderSession();
    await openAdd(user);
    await screen.findByRole("button", { name: /^Squat/ });
    await close(user);

    vi.spyOn(repository, "list").mockReturnValue(new Promise(() => {}));
    await openAdd(user);
    expect(screen.getByText("Chargement des exercices…")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Squat/ })).not.toBeInTheDocument();
  });

  it.each(["bibliothèque", "réglages", "matériel"])(
    "propose les exercices déjà faits même sans « %s »",
    async (name) => {
      const user = await renderSession();
      unreadable.add(name);
      await openAdd(user);
      expect(await screen.findByRole("button", { name: /^Squat/ })).toBeInTheDocument();
    },
  );

  it("permet de créer un exercice même si l'historique est illisible", async () => {
    const user = await renderSession();
    vi.spyOn(repository, "list").mockRejectedValue(new Error("illisible"));
    await openAdd(user);
    expect(
      await screen.findByText("Aucun exercice enregistré pour le moment."),
    ).toBeInTheDocument();
  });

  it("lit la séance à l'écran, pas sa dernière version enregistrée", async () => {
    const user = await renderSession();
    vi.spyOn(repository, "save").mockRejectedValue(new Error("plein"));
    await user.click(screen.getByRole("button", { name: "Modifier l'exercice Squat" }));
    const name = await screen.findByLabelText(/Nom/);
    await user.clear(name);
    await user.type(name, "Fentes");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    await screen.findByRole("heading", { name: "Fentes" });

    await openAdd(user);
    expect(await screen.findByRole("button", { name: /^Fentes/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Squat/ })).not.toBeInTheDocument();
  });
});

describe("matériel proposé", () => {
  it("est lu dès l'ouverture de la séance", async () => {
    await saveEquipment(database, ["Landmine"]);
    const user = await renderSession();
    await user.click(screen.getByRole("button", { name: "Modifier l'exercice Squat" }));
    expect(await screen.findByRole("radio", { name: "Landmine" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Haltère" })).not.toBeInTheDocument();
  });

  it("est relu à chaque ouverture de « + Exercice »", async () => {
    const user = await renderSession();
    await saveEquipment(database, ["Landmine"]);
    const dialog = await openAdd(user);
    await screen.findByRole("button", { name: /^Squat/ });
    await user.type(within(dialog).getByLabelText("Nom de l'exercice"), "Curl");
    await user.click(screen.getByRole("button", { name: /Créer « Curl »/ }));
    expect(await screen.findByRole("radio", { name: "Landmine" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Haltère" })).not.toBeInTheDocument();
  });
});

describe("ajout d'un exercice", () => {
  it("s'annule", async () => {
    await library({ name: "Dips" });
    const user = await renderSession();
    await openAdd(user);
    await user.click(await screen.findByRole("button", { name: /^Dips/ }));
    expect(await screen.findByText("Exercice ajouté")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.queryByRole("heading", { name: "Dips" })).not.toBeInTheDocument();
  });

  it("avec d'autres réglages garde ceux de la bibliothèque pour la première série", async () => {
    await library({ name: "Dips", defaults: { reps: 12, weight: 7.5 } });
    const user = await renderSession();
    await openAdd(user);
    await user.click(
      await screen.findByRole("button", { name: "Ajouter Dips avec d'autres réglages" }),
    );
    await user.click(await screen.findByRole("button", { name: "Ajouter à la séance" }));
    await waitFor(async () =>
      expect((await stored("Dips"))?.sets).toMatchObject([{ reps: 12, weight: 7.5 }]),
    );
  });
});

describe("ajout d'une variante", () => {
  async function addVariant() {
    await library({
      name: "Fly",
      defaults: { weight: 6, doubled: true },
      variants: [{ id: "v1", name: "Haute" }],
    });
    const user = await renderSession();
    await openAdd(user);
    await user.click(
      await screen.findByRole("button", { name: "Ajouter la variante Haute de Fly" }),
    );
    return user;
  }

  it("l'annonce et reprend les réglages de l'exercice", async () => {
    await addVariant();
    expect(await screen.findByText("Haute ajoutée à Fly")).toBeInTheDocument();
    await waitFor(async () =>
      expect((await stored("Fly"))?.sets).toMatchObject([
        { label: "Haute", weight: 6, multiplier: 2 },
      ]),
    );
  });

  it("s'annule", async () => {
    const user = await addVariant();
    await close(user);
    expect(await screen.findByText("Variante ajoutée")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.queryByRole("heading", { name: "Fly" })).not.toBeInTheDocument();
  });
});
