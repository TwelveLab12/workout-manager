import "fake-indexeddb/auto";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLibraryExercise } from "@/domain/exercise-library";
import { saveLibraryExercise } from "@/lib/exercise-library/exercise-library-store";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { a11yViolations } from "@/test/a11y";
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
  db.close();
});

describe("ExercisesScreen (accessibilité)", () => {
  it("la liste n'a aucune violation axe", async () => {
    const { container } = render(<ExercisesScreen />);
    await screen.findByRole("heading", { level: 3, name: "Pec fly" });
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("l'éditeur n'a aucune violation axe et prend le focus sur le nom", async () => {
    const user = userEvent.setup();
    const { container } = render(<ExercisesScreen />);
    await user.click(await screen.findByRole("button", { name: "Modifier Pec fly" }));
    expect(screen.getByLabelText(/Nom/)).toHaveFocus();
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("Annuler rend le focus au bouton « Modifier » de l'exercice", async () => {
    const user = userEvent.setup();
    render(<ExercisesScreen />);
    await user.click(await screen.findByRole("button", { name: "Modifier Pec fly" }));
    await user.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.getByRole("button", { name: "Modifier Pec fly" })).toHaveFocus();
  });

  it("se règle au clavier : Espace coche « 2 éléments chargés »", async () => {
    const user = userEvent.setup();
    render(<ExercisesScreen />);
    const box = await screen.findByRole("checkbox", { name: /2 éléments chargés/ });
    box.focus();
    await user.keyboard(" ");
    expect(box).toBeChecked();
  });

  it("le matériel se coche au clavier", async () => {
    const user = userEvent.setup();
    render(<ExercisesScreen />);
    const box = await screen.findByRole("checkbox", { name: "Machine" });
    box.focus();
    await user.keyboard(" ");
    expect(box).not.toBeChecked();
  });

  it("l'éditeur avec des variantes n'a aucune violation axe", async () => {
    const user = userEvent.setup();
    const { container } = render(<ExercisesScreen />);
    await user.click(await screen.findByRole("button", { name: "Modifier Pec fly" }));
    await user.type(screen.getByLabelText("Ajouter une variante"), "Haute{Enter}");
    expect(await screen.findByText("Variante « Haute »")).toBeVisible();
    expect(await a11yViolations(container)).toEqual([]);
  });
});
