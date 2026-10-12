import "fake-indexeddb/auto";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLibraryExercise } from "@/domain/exercise-library";
import { saveLibraryExercise } from "@/lib/exercise-library/exercise-library-store";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { a11yViolations } from "@/test/a11y";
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

let db: WorkoutDatabase;
beforeEach(async () => {
  db = new WorkoutDatabase(crypto.randomUUID());
  holder.repository = new DexieWorkoutRepository(db);
  holder.database = db;
  await saveLibraryExercise(
    db,
    createLibraryExercise({
      id: "a",
      now: "2026-10-11T10:00:00.000Z",
      name: "Pec fly",
      equipment: "Poulie",
    }),
  );
});
afterEach(() => {
  cleanup();
  clearExerciseDrafts();
  db.close();
});

describe("ExercisesScreen (accessibilité)", () => {
  it("la liste n'a aucune violation axe", async () => {
    const { container } = render(<ExercisesScreen />);
    await screen.findByRole("button", { name: "Modifier Pec fly" });
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("chaque onglet de la page n'a aucune violation axe", async () => {
    const user = userEvent.setup();
    const { container } = render(<ExercisesScreen />);
    await screen.findByRole("button", { name: "Modifier Pec fly" });
    for (const name of ["Par défaut", "Matériel", "Exercices"]) {
      await user.click(screen.getByRole("tab", { name }));
      expect(await a11yViolations(container)).toEqual([]);
    }
  });

  it("les onglets de la page se parcourent au clavier : flèches, Début, Fin, puis Entrée", async () => {
    const user = userEvent.setup();
    render(<ExercisesScreen />);
    await screen.findByRole("button", { name: "Modifier Pec fly" });
    screen.getByRole("tab", { name: "Exercices" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Par défaut" })).toHaveFocus();
    await user.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Matériel" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("tab", { name: "Matériel", selected: true })).toBeInTheDocument();
    expect(screen.getByRole("tabpanel", { name: "Matériel" })).toBeVisible();
    await user.keyboard("{Home}");
    expect(screen.getByRole("tab", { name: "Exercices" })).toHaveFocus();
  });

  it("un onglet relié à son panneau : le panneau fermé reste dans le DOM", async () => {
    render(<ExercisesScreen />);
    await screen.findByRole("button", { name: "Modifier Pec fly" });
    const tab = screen.getByRole("tab", { name: "Matériel" });
    const panel = document.getElementById(tab.getAttribute("aria-controls")!);
    expect(panel).toBeInTheDocument();
    expect(panel).not.toBeVisible();
  });

  it("l'éditeur n'a aucune violation axe dans chaque onglet et prend le focus sur le nom", async () => {
    const user = userEvent.setup();
    const { container } = render(<ExercisesScreen />);
    await user.click(await screen.findByRole("button", { name: "Modifier Pec fly" }));
    expect(screen.getByLabelText(/Nom/)).toHaveFocus();
    for (const name of ["Fiche", "Réglages", "Variantes"]) {
      await user.click(screen.getByRole("tab", { name }));
      expect(await a11yViolations(container)).toEqual([]);
    }
  });

  it("les onglets de l'éditeur se parcourent au clavier", async () => {
    const user = userEvent.setup();
    render(<ExercisesScreen />);
    await user.click(await screen.findByRole("button", { name: "Modifier Pec fly" }));
    screen.getByRole("tab", { name: "Fiche" }).focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Variantes" })).toHaveFocus();
    await user.keyboard(" ");
    expect(screen.getByRole("tab", { name: "Variantes", selected: true })).toBeInTheDocument();
    expect(screen.getByLabelText("Ajouter une variante")).toBeVisible();
  });

  it("Annuler rend le focus au bouton « Modifier » de l'exercice", async () => {
    const user = userEvent.setup();
    render(<ExercisesScreen />);
    await user.click(await screen.findByRole("button", { name: "Modifier Pec fly" }));
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Modifier Pec fly" })).toHaveFocus(),
    );
  });

  it("se règle au clavier : Espace coche « 2 éléments chargés »", async () => {
    const user = userEvent.setup();
    render(<ExercisesScreen />);
    await screen.findByRole("button", { name: "Modifier Pec fly" });
    await user.click(screen.getByRole("tab", { name: "Par défaut" }));
    const box = screen.getByRole("checkbox", { name: /2 éléments chargés/ });
    box.focus();
    await user.keyboard(" ");
    expect(box).toBeChecked();
  });

  it("le matériel se coche au clavier", async () => {
    const user = userEvent.setup();
    render(<ExercisesScreen />);
    await screen.findByRole("button", { name: "Modifier Pec fly" });
    await user.click(screen.getByRole("tab", { name: "Matériel" }));
    const box = screen.getByRole("checkbox", { name: "Machine" });
    box.focus();
    await user.keyboard(" ");
    expect(box).not.toBeChecked();
  });

  it("l'éditeur avec des variantes et une erreur n'a aucune violation axe", async () => {
    const user = userEvent.setup();
    const { container } = render(<ExercisesScreen />);
    await user.click(await screen.findByRole("button", { name: "Modifier Pec fly" }));
    await user.click(screen.getByRole("tab", { name: "Variantes" }));
    await user.type(screen.getByLabelText("Ajouter une variante"), "Haute{Enter}");
    expect(await screen.findByText("Variante « Haute »")).toBeVisible();
    await user.type(screen.getByLabelText(/Répétitions, Haute/), "0");
    expect(await screen.findByText("Saisis un nombre entier, 1 ou plus.")).toBeVisible();
    expect(await a11yViolations(container)).toEqual([]);
  });
});
