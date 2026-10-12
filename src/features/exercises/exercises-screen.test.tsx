import "fake-indexeddb/auto";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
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
import { clearExerciseDrafts } from "./exercise-editor";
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
  clearExerciseDrafts();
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
  await screen.findByRole("heading", { level: 2, name: "Mes exercices" });
  return user;
}

type User = Awaited<ReturnType<typeof renderScreen>>;
const goToTab = (user: User, name: string) => user.click(screen.getByRole("tab", { name }));
const rowOf = (name: RegExp | string) => screen.findByRole("button", { name });

describe("page des exercices", () => {
  it("annonce une liste vide", async () => {
    await renderScreen();
    expect(screen.getByText(/Aucun exercice pour le moment/)).toBeInTheDocument();
  });

  it("liste les exercices de l'historique avec leur équipement, la liste en premier", async () => {
    await seedHistory();
    await renderScreen();
    const row = await rowOf(/^Modifier Squat/);
    expect(within(row).getByText("Barre")).toBeInTheDocument();
    // Les réglages ne sont plus avant la liste : ils sont dans leurs onglets.
    expect(screen.getByRole("tab", { name: "Exercices", selected: true })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Réglages par défaut" })).not.toBeInTheDocument();
  });

  it("filtre la liste en tapant et annonce le nombre de résultats", async () => {
    await saveLibraryExercise(db, createLibraryExercise({ id: "a", now: T, name: "Dips" }));
    await saveLibraryExercise(db, createLibraryExercise({ id: "b", now: T, name: "Squat" }));
    await saveLibraryExercise(
      db,
      createLibraryExercise({ id: "c", now: T, name: "Squat bulgare" }),
    );
    const user = await renderScreen();
    await user.type(screen.getByLabelText("Rechercher un exercice"), "squ");
    expect(await screen.findByText("2 exercices trouvés.")).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Modifier Dips/ })).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Rechercher un exercice"), "zzz");
    expect(await screen.findByText("Aucun exercice trouvé.")).toBeVisible();
  });

  it("crée un exercice avec des réglages propres, seuls les écarts sont gardés", async () => {
    const user = await renderScreen();
    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    await user.type(screen.getByLabelText(/Nom/), "Pec fly à la poulie");
    await user.click(screen.getByRole("radio", { name: "Poulie" }));
    await goToTab(user, "Réglages");
    const reps = screen.getByLabelText("Répétitions de départ");
    await user.clear(reps);
    await user.type(reps, "12");
    await user.click(screen.getByRole("checkbox", { name: /2 éléments chargés/ }));
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(await rowOf(/^Modifier Pec fly à la poulie/)).toBeVisible();
    expect(screen.getAllByRole("status")[0]).toHaveTextContent(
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
    await user.click(await rowOf(/^Modifier Squat/));
    const name = screen.getByLabelText(/Nom/);
    await user.clear(name);
    await user.type(name, "Squat barre");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(await rowOf(/^Modifier Squat barre/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Modifier Squat" })).not.toBeInTheDocument();
    const rows = await listLibrary(db);
    expect(rows.filter((row) => row.deletedAt === null)).toMatchObject([{ name: "Squat barre" }]);
  });

  it("garde en écart le pas de l'exercice, pas celui du global", async () => {
    await seedHistory();
    const user = await renderScreen();
    await user.click(await rowOf(/^Modifier Squat/));
    await goToTab(user, "Réglages");
    // Le pas de la fiche (5) est déjà coché dans l'éditeur.
    const panel = screen.getByRole("tabpanel", { name: /Réglages/ });
    expect(within(panel).getByRole("radio", { name: "5" })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(async () =>
      expect((await listLibrary(db)).find((row) => row.name === "Squat")?.defaults).toEqual({
        weightStep: 5,
      }),
    );
  });

  it("supprime depuis la fiche après confirmation, et l'exercice de l'historique ne revient pas", async () => {
    await seedHistory();
    const user = await renderScreen();
    await user.click(await rowOf(/^Modifier Squat/));
    await user.click(screen.getByRole("button", { name: "Supprimer l'exercice" }));
    expect(screen.getByRole("button", { name: "Annuler la suppression" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Confirmer la suppression" }));

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /^Modifier Squat/ })).not.toBeInTheDocument(),
    );
    expect(screen.getAllByRole("status")[0]).toHaveTextContent(
      "Exercice « Squat » supprimé de la liste.",
    );
    // Les séances déjà faites ne changent pas.
    expect((await repository.list())[0]?.items).toHaveLength(1);
  });

  it("annule la suppression sans rien effacer", async () => {
    await saveLibraryExercise(db, createLibraryExercise({ id: "a", now: T, name: "Dips" }));
    const user = await renderScreen();
    await user.click(await rowOf(/^Modifier Dips/));
    await user.click(screen.getByRole("button", { name: "Supprimer l'exercice" }));
    await user.click(screen.getByRole("button", { name: "Annuler la suppression" }));
    expect(screen.getByRole("button", { name: "Supprimer l'exercice" })).toBeVisible();
    expect((await listLibrary(db))[0]?.deletedAt).toBeNull();
  });

  it("supprime un exercice de la bibliothèque (suppression logique)", async () => {
    await saveLibraryExercise(db, createLibraryExercise({ id: "a", now: T, name: "Dips" }));
    const user = await renderScreen();
    await user.click(await rowOf(/^Modifier Dips/));
    await user.click(screen.getByRole("button", { name: "Supprimer l'exercice" }));
    await user.click(screen.getByRole("button", { name: "Confirmer la suppression" }));
    await waitFor(async () => expect((await listLibrary(db))[0]?.deletedAt).not.toBeNull());
  });

  it("enregistre les réglages globaux et sait revenir aux valeurs de l'application", async () => {
    const user = await renderScreen();
    await goToTab(user, "Par défaut");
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
    await goToTab(user, "Par défaut");
    expect(screen.getByRole("radio", { name: /2,5/ })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "lb" }));
    expect(screen.getByRole("radio", { name: "5" })).toBeChecked();
  });
});

describe("onglets de la page et adresse", () => {
  it("garde l'onglet dans l'URL sans empiler l'historique", async () => {
    const user = await renderScreen();
    const before = window.history.length;
    await goToTab(user, "Matériel");
    expect(window.location.search).toBe("?section=materiel");
    expect(window.history.length).toBe(before);
    expect(screen.getByRole("heading", { level: 2, name: "Mon matériel" })).toBeVisible();
    await goToTab(user, "Exercices");
    expect(window.location.search).toBe("");
  });

  it("ouvre l'onglet demandé par l'URL", async () => {
    window.history.replaceState(null, "", "/exercices?section=defauts");
    render(<ExercisesScreen />);
    expect(
      await screen.findByRole("heading", { level: 2, name: "Réglages par défaut" }),
    ).toBeVisible();
    expect(screen.getByRole("tab", { name: "Par défaut", selected: true })).toBeInTheDocument();
  });

  it("l'éditeur a une adresse : Retour le ferme et la liste revient", async () => {
    await seedHistory();
    const user = await renderScreen();
    await user.click(await rowOf(/^Modifier Squat/));
    expect(window.location.search).toBe("?exercice=Squat");
    expect(screen.getByRole("heading", { level: 2, name: "Modifier Squat" })).toBeVisible();
    await act(async () => window.history.back());
    expect(await screen.findByRole("heading", { level: 2, name: "Mes exercices" })).toBeVisible();
    expect(window.location.search).toBe("");
  });

  it("ouvre directement l'éditeur d'un exercice depuis un lien", async () => {
    await seedHistory();
    window.history.replaceState(null, "", "/exercices?exercice=Squat");
    render(<ExercisesScreen />);
    expect(await screen.findByRole("heading", { level: 2, name: "Modifier Squat" })).toBeVisible();
  });

  it("dit qu'un exercice du lien n'existe plus et ouvre la liste", async () => {
    window.history.replaceState(null, "", "/exercices?exercice=Fantôme");
    render(<ExercisesScreen />);
    expect(await screen.findByRole("heading", { level: 2, name: "Mes exercices" })).toBeVisible();
    expect(screen.getAllByRole("status")[0]).toHaveTextContent(
      "L'exercice « Fantôme » n'existe plus.",
    );
    await waitFor(() => expect(window.location.search).toBe(""));
  });

  it("reprend la saisie d'un éditeur quitté par Retour, et Annuler l'efface", async () => {
    const user = await renderScreen();
    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    await user.type(screen.getByLabelText(/Nom/), "Nom en cours");
    await act(async () => window.history.back());
    await screen.findByRole("heading", { level: 2, name: "Mes exercices" });

    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    expect(screen.getByLabelText(/Nom/)).toHaveValue("Nom en cours");
    expect(screen.getByText(/Ta saisie précédente est reprise/)).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Annuler" }));
    await screen.findByRole("heading", { level: 2, name: "Mes exercices" });
    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    expect(screen.getByLabelText(/Nom/)).toHaveValue("");
  });
});

describe("onglets de l'éditeur", () => {
  it("garde la saisie en changeant d'onglet", async () => {
    const user = await renderScreen();
    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    await user.type(screen.getByLabelText(/Nom/), "Tractions");
    await goToTab(user, "Réglages");
    const reps = screen.getByLabelText("Répétitions de départ");
    await user.clear(reps);
    await user.type(reps, "6");
    await goToTab(user, "Variantes");
    await user.type(screen.getByLabelText("Ajouter une variante"), "Prise large{Enter}");
    await goToTab(user, "Fiche");
    expect(screen.getByLabelText(/Nom/)).toHaveValue("Tractions");
    await goToTab(user, "Réglages");
    expect(screen.getByLabelText("Répétitions de départ")).toHaveValue("6");
    await goToTab(user, "Variantes");
    expect(screen.getByText("Variante « Prise large »")).toBeVisible();
  });

  it("un nom manquant, depuis un autre onglet, ouvre la fiche, focalise le champ et marque l'onglet", async () => {
    const user = await renderScreen();
    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    await goToTab(user, "Variantes");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(screen.getByRole("tab", { name: /^Fiche/, selected: true })).toHaveTextContent(
      "À corriger",
    );
    expect(screen.getByLabelText(/Nom/)).toHaveFocus();
    expect(screen.getByText("Donne un nom à l'exercice.")).toHaveAttribute("role", "alert");
  });

  it("un réglage invalide dit pourquoi, bloque l'enregistrement et ramène au champ", async () => {
    const user = await renderScreen();
    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    await user.type(screen.getByLabelText(/Nom/), "Tractions");
    await goToTab(user, "Réglages");
    const reps = screen.getByLabelText("Répétitions de départ");
    await user.clear(reps);
    expect(await screen.findByText("Saisis un nombre entier, 1 ou plus.")).toHaveAttribute(
      "role",
      "alert",
    );
    expect(reps).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("tab", { name: /^Réglages/ })).toHaveTextContent("À corriger");

    await goToTab(user, "Fiche");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(screen.getByRole("tab", { name: /^Réglages/, selected: true })).toBeInTheDocument();
    expect(reps).toHaveFocus();
    expect(await listLibrary(db)).toEqual([]);

    await user.type(reps, "5");
    expect(screen.queryByText("Saisis un nombre entier, 1 ou plus.")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(async () => expect(await listLibrary(db)).toMatchObject([{ name: "Tractions" }]));
  });

  it("« Enregistrer » reste collé en bas de l'éditeur", async () => {
    const user = await renderScreen();
    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    const bar = screen.getByRole("button", { name: "Enregistrer" }).parentElement!.parentElement!;
    expect(bar.className).toContain("sticky");
    expect(bar.className).toContain("bottom-0");
  });
});

describe("mon matériel", () => {
  it("coche tout le matériel d'origine par défaut", async () => {
    const user = await renderScreen();
    await goToTab(user, "Matériel");
    expect(screen.getByRole("checkbox", { name: "Barre" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Poulie" })).toBeChecked();
  });

  it("enregistre ce qu'on décoche, et le nouvel exercice ne propose plus que le reste", async () => {
    const user = await renderScreen();
    await goToTab(user, "Matériel");
    await user.click(screen.getByRole("checkbox", { name: "Kettlebell" }));
    await waitFor(async () => expect(await loadEquipment(db)).not.toContain("Kettlebell"));

    await goToTab(user, "Exercices");
    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    expect(screen.getByRole("radio", { name: "Barre" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Kettlebell" })).not.toBeInTheDocument();
  });

  it("ajoute un matériel à soi, le propose, puis le retire", async () => {
    const user = await renderScreen();
    await goToTab(user, "Matériel");
    await user.type(screen.getByLabelText("Ajouter un matériel"), "Landmine");
    await user.click(screen.getByRole("button", { name: "Ajouter" }));
    expect(await screen.findByText("Landmine")).toBeVisible();
    expect(screen.getByLabelText("Ajouter un matériel")).toHaveValue("");
    await waitFor(async () => expect(await loadEquipment(db)).toContain("Landmine"));

    await goToTab(user, "Exercices");
    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    expect(screen.getByRole("radio", { name: "Landmine" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Annuler" }));

    await goToTab(user, "Matériel");
    await user.click(screen.getByRole("button", { name: "Retirer Landmine" }));
    await waitFor(async () => expect(await loadEquipment(db)).not.toContain("Landmine"));
    expect(screen.queryByText("Landmine")).not.toBeInTheDocument();
  });

  it("refuse un nom vide ou déjà présent, et le dit", async () => {
    const user = await renderScreen();
    await goToTab(user, "Matériel");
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
    await user.click(await rowOf(/^Modifier Squat/));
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
    await goToTab(user, "Variantes");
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
    await goToTab(user, "Variantes");
    await user.click(screen.getAllByRole("button", { name: "Ajouter" }).at(-1)!);
    expect(await screen.findByText("Donne un nom à la variante.")).toHaveAttribute("role", "alert");
    await user.type(screen.getByLabelText("Ajouter une variante"), "Haute{Enter}");
    await user.type(screen.getByLabelText("Ajouter une variante"), "haute{Enter}");
    expect(await screen.findByText("Une variante porte déjà ce nom.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Retirer la variante Haute" }));
    expect(screen.queryByText("Variante « Haute »")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Ajouter une variante")).toHaveFocus();
  });

  it("une valeur de variante invalide le dit et bloque l'enregistrement", async () => {
    const user = await renderScreen();
    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    await user.type(screen.getByLabelText(/^Nom/), "Fly");
    await goToTab(user, "Variantes");
    await user.type(screen.getByLabelText("Ajouter une variante"), "Haute{Enter}");
    await user.type(screen.getByLabelText(/Répétitions, Haute/), "0");
    expect(await screen.findByText("Saisis un nombre entier, 1 ou plus.")).toBeVisible();
    expect(screen.getByRole("tab", { name: /^Variantes/ })).toHaveTextContent("À corriger");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(screen.getByLabelText(/Répétitions, Haute/)).toHaveFocus();
    expect(await listLibrary(db)).toEqual([]);
  });

  it("n'affiche le réglage de poulie que pour un exercice à la poulie", async () => {
    const user = await renderScreen();
    await user.click(screen.getByRole("button", { name: "Ajouter un exercice" }));
    await goToTab(user, "Variantes");
    await user.type(screen.getByLabelText("Ajouter une variante"), "Haute{Enter}");
    expect(screen.queryByRole("group", { name: /Position de la poulie/ })).not.toBeInTheDocument();
    await goToTab(user, "Fiche");
    await user.click(screen.getByRole("radio", { name: "Poulie" }));
    await goToTab(user, "Variantes");
    expect(screen.getByRole("group", { name: "Position de la poulie, Haute" })).toBeVisible();
  });
});
