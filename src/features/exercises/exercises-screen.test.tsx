import "fake-indexeddb/auto";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP_DEFAULTS, createLibraryExercise } from "@/domain/exercise-library";
import { addExercise, createExercise, createSet, createWorkout } from "@/domain/operations";
import {
  listLibrary,
  loadEquipment,
  loadGlobalDefaults,
  saveEquipment,
  saveLibraryExercise,
} from "@/lib/exercise-library/exercise-library-store";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { ExercisesScreen } from "./exercises-screen";

const holder = vi.hoisted(() => ({
  repository: undefined as unknown,
  database: undefined as unknown,
}));
vi.mock("@/lib/repositories/get-workout-repository", () => ({
  getWorkoutRepository: () => holder.repository,
  getWorkoutDatabase: () => holder.database,
}));

const T = "2026-10-07T12:00:00.000Z";
const databases: WorkoutDatabase[] = [];
let db: WorkoutDatabase;
let repository: DexieWorkoutRepository;

beforeEach(() => {
  db = new WorkoutDatabase(crypto.randomUUID());
  databases.push(db);
  repository = new DexieWorkoutRepository(db);
  holder.repository = repository;
  holder.database = db;
});
afterEach(() => {
  cleanup();
  for (const database of databases.splice(0)) database.close();
});

/** Une séance passée qui a fait « Squat », pour alimenter l'historique. */
async function seedHistory() {
  const squat = createExercise({
    id: crypto.randomUUID(),
    now: T,
    exercise: { name: "Squat", equipment: "Barre", weightStep: 5 },
    sets: [createSet(crypto.randomUUID(), { reps: 5, weight: 100 })],
  });
  const result = addExercise(
    createWorkout({ id: crypto.randomUUID(), date: "2026-10-07", now: T }),
    squat,
    T,
  );
  if (!result.ok) throw new Error("fixture");
  await repository.save(result.workout);
}

async function renderScreen() {
  const user = userEvent.setup();
  render(<ExercisesScreen />);
  await screen.findByRole("heading", { level: 2, name: "Réglages par défaut" });
  return user;
}

describe("page des exercices", () => {
  it("annonce une liste vide", async () => {
    await renderScreen();
    expect(screen.getByText(/Aucun exercice pour le moment/)).toBeInTheDocument();
  });

  it("liste les exercices de l'historique avec leur équipement", async () => {
    await seedHistory();
    await renderScreen();
    const item = (await screen.findByRole("heading", { level: 3, name: "Squat" })).closest("li");
    expect(within(item!).getByText("Barre")).toBeInTheDocument();
  });

  it("crée un exercice avec des réglages propres, seuls les écarts sont gardés", async () => {
    const user = await renderScreen();
    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    await user.type(screen.getByLabelText(/Nom/), "Pec fly à la poulie");
    await user.click(screen.getByRole("radio", { name: "Poulie" }));
    const reps = screen.getByLabelText("Répétitions de départ");
    await user.clear(reps);
    await user.type(reps, "12");
    await user.click(screen.getByRole("checkbox", { name: /2 éléments chargés/ }));
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(
      await screen.findByRole("heading", { level: 3, name: "Pec fly à la poulie" }),
    ).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Exercice « Pec fly à la poulie » enregistré.",
    );
    expect(await listLibrary(db)).toMatchObject([
      {
        name: "Pec fly à la poulie",
        equipment: "Poulie",
        defaults: { reps: 12, doubled: true },
      },
    ]);
  });

  it("refuse un nom vide ou déjà pris, et le dit", async () => {
    await seedHistory();
    const user = await renderScreen();
    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText("Donne un nom à l'exercice.")).toHaveAttribute("role", "alert");
    await user.type(screen.getByLabelText(/Nom/), "squat");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText("Un exercice porte déjà ce nom.")).toBeVisible();
    expect(await listLibrary(db)).toEqual([]);
  });

  it("modifier un exercice de l'historique le copie dans la bibliothèque, renommer masque l'ancien nom", async () => {
    await seedHistory();
    const user = await renderScreen();
    await user.click(await screen.findByRole("button", { name: "Modifier Squat" }));
    const name = screen.getByLabelText(/Nom/);
    await user.clear(name);
    await user.type(name, "Squat barre");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(await screen.findByRole("heading", { level: 3, name: "Squat barre" })).toBeVisible();
    expect(screen.queryByRole("heading", { level: 3, name: "Squat" })).not.toBeInTheDocument();
    const rows = await listLibrary(db);
    expect(rows.filter((row) => row.deletedAt === null)).toMatchObject([{ name: "Squat barre" }]);
  });

  it("garde en écart le pas de l'exercice, pas celui du global", async () => {
    await seedHistory();
    const user = await renderScreen();
    await user.click(await screen.findByRole("button", { name: "Modifier Squat" }));
    // Le pas de la fiche (5) est déjà coché dans l'éditeur.
    const editor = screen.getByRole("heading", { level: 3, name: "Réglages de cet exercice" });
    expect(within(editor.parentElement!).getByRole("radio", { name: "5" })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(async () =>
      expect((await listLibrary(db)).find((row) => row.name === "Squat")?.defaults).toEqual({
        weightStep: 5,
      }),
    );
  });

  it("supprime après confirmation, et l'exercice de l'historique ne revient pas", async () => {
    await seedHistory();
    const user = await renderScreen();
    await user.click(await screen.findByRole("button", { name: "Supprimer Squat" }));
    expect(screen.getByRole("button", { name: "Annuler" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Confirmer la suppression" }));

    await waitFor(() =>
      expect(screen.queryByRole("heading", { level: 3, name: "Squat" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Exercice « Squat » supprimé de la liste.",
    );
    // Les séances déjà faites ne changent pas.
    expect((await repository.list())[0]?.items).toHaveLength(1);
  });

  it("supprime un exercice de la bibliothèque (suppression logique)", async () => {
    await saveLibraryExercise(db, createLibraryExercise({ id: "a", now: T, name: "Dips" }));
    const user = await renderScreen();
    await user.click(await screen.findByRole("button", { name: "Supprimer Dips" }));
    await user.click(screen.getByRole("button", { name: "Confirmer la suppression" }));
    await waitFor(async () => expect((await listLibrary(db))[0]?.deletedAt).not.toBeNull());
  });

  it("enregistre les réglages globaux et sait revenir aux valeurs de l'application", async () => {
    const user = await renderScreen();
    await user.click(screen.getByRole("radio", { name: "lb" }));
    const reps = screen.getByLabelText("Répétitions de départ");
    await user.clear(reps);
    await user.type(reps, "10");
    await user.click(screen.getByRole("radio", { name: "1:30" }));
    await waitFor(async () =>
      expect(await loadGlobalDefaults(db)).toMatchObject({ unit: "lb", reps: 10, restSec: 90 }),
    );

    await user.click(screen.getByRole("button", { name: /Revenir aux valeurs de l'application/ }));
    await waitFor(async () => expect(await loadGlobalDefaults(db)).toEqual(APP_DEFAULTS));
    expect(screen.getByLabelText("Répétitions de départ")).toHaveValue("8");
  });

  it("le pas suit l'unité : passer en lb propose les pas des lb", async () => {
    const user = await renderScreen();
    expect(screen.getByRole("radio", { name: /2,5/ })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "lb" }));
    expect(screen.getByRole("radio", { name: "5" })).toBeChecked();
  });
});

describe("mon matériel", () => {
  it("coche tout le matériel d'origine par défaut", async () => {
    await renderScreen();
    expect(screen.getByRole("checkbox", { name: "Barre" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Poulie" })).toBeChecked();
  });

  it("enregistre ce qu'on décoche, et le nouvel exercice ne propose plus que le reste", async () => {
    const user = await renderScreen();
    await user.click(screen.getByRole("checkbox", { name: "Kettlebell" }));
    await waitFor(async () => expect(await loadEquipment(db)).not.toContain("Kettlebell"));

    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    expect(screen.getByRole("radio", { name: "Barre" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Kettlebell" })).not.toBeInTheDocument();
  });

  it("ajoute un matériel à soi, le propose, puis le retire", async () => {
    const user = await renderScreen();
    await user.type(screen.getByLabelText("Ajouter un matériel"), "Landmine");
    await user.click(screen.getByRole("button", { name: "Ajouter" }));
    expect(await screen.findByText("Landmine")).toBeVisible();
    expect(screen.getByLabelText("Ajouter un matériel")).toHaveValue("");
    await waitFor(async () => expect(await loadEquipment(db)).toContain("Landmine"));

    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    expect(screen.getByRole("radio", { name: "Landmine" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Annuler" }));

    await user.click(screen.getByRole("button", { name: "Retirer Landmine" }));
    await waitFor(async () => expect(await loadEquipment(db)).not.toContain("Landmine"));
    expect(screen.queryByText("Landmine")).not.toBeInTheDocument();
  });

  it("refuse un nom vide ou déjà présent, et le dit", async () => {
    const user = await renderScreen();
    await user.click(screen.getByRole("button", { name: "Ajouter" }));
    expect(await screen.findByText("Donne un nom au matériel.")).toHaveAttribute("role", "alert");
    await user.type(screen.getByLabelText("Ajouter un matériel"), "barre");
    await user.click(screen.getByRole("button", { name: "Ajouter" }));
    expect(await screen.findByText("Ce matériel est déjà dans la liste.")).toBeVisible();
  });

  it("garde le matériel d'un exercice même s'il n'est plus dans la liste", async () => {
    await seedHistory();
    await saveEquipment(db, ["Haltère"]);
    const user = await renderScreen();
    await user.click(await screen.findByRole("button", { name: "Modifier Squat" }));
    expect(screen.getByRole("radio", { name: "Barre" })).toBeChecked();
    expect(screen.queryByRole("radio", { name: "Poulie" })).not.toBeInTheDocument();
  });
});

describe("variantes", () => {
  it("ajoute des variantes à un exercice, avec leurs réglages, et les garde", async () => {
    const user = await renderScreen();
    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    await user.type(screen.getByLabelText(/^Nom/), "Chest fly");
    await user.click(screen.getByRole("radio", { name: "Poulie" }));
    await user.type(screen.getByLabelText("Ajouter une variante"), "Poulie haute{Enter}");
    await user.type(screen.getByLabelText("Ajouter une variante"), "Poulie basse");
    await user.click(screen.getAllByRole("button", { name: "Ajouter" }).at(-1)!);

    expect(await screen.findByText("Variante « Poulie haute »")).toBeVisible();
    // Entrée dans le champ ajoute la variante sans envoyer l'exercice.
    expect(screen.getByRole("heading", { name: "Nouvel exercice" })).toBeVisible();
    const plus = screen.getByRole("button", { name: "Position de la poulie, Poulie haute : plus" });
    for (let i = 0; i < 3; i++) await user.click(plus);
    await user.type(screen.getByLabelText(/Répétitions, Poulie basse/), "15");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(async () => {
      const [row] = await listLibrary(db);
      expect(row?.variants).toMatchObject([
        { name: "Poulie haute", cablePosition: 3 },
        { name: "Poulie basse", reps: 15 },
      ]);
    });
  });

  it("refuse un nom de variante vide ou en double, et la retire", async () => {
    const user = await renderScreen();
    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    await user.click(screen.getAllByRole("button", { name: "Ajouter" }).at(-1)!);
    expect(await screen.findByText("Donne un nom à la variante.")).toHaveAttribute("role", "alert");
    await user.type(screen.getByLabelText("Ajouter une variante"), "Haute{Enter}");
    await user.type(screen.getByLabelText("Ajouter une variante"), "haute{Enter}");
    expect(await screen.findByText("Une variante porte déjà ce nom.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Retirer la variante Haute" }));
    expect(screen.queryByText("Variante « Haute »")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Ajouter une variante")).toHaveFocus();
  });

  it("n'affiche le réglage de poulie que pour un exercice à la poulie", async () => {
    const user = await renderScreen();
    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    await user.type(screen.getByLabelText("Ajouter une variante"), "Haute{Enter}");
    expect(screen.queryByRole("group", { name: /Position de la poulie/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Poulie" }));
    expect(screen.getByRole("group", { name: "Position de la poulie, Haute" })).toBeVisible();
  });
});
