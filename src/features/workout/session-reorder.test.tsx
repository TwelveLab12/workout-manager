import "fake-indexeddb/auto";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

let database: WorkoutDatabase;

beforeEach(() => {
  database = new WorkoutDatabase(crypto.randomUUID());
  holder.database = database;
  window.scrollTo = vi.fn();
});
afterEach(() => {
  cleanup();
  database.close();
});

async function renderSession() {
  const repository = new DexieWorkoutRepository(database);
  await seedSession(repository, [
    { name: "Squat", sets: 2 },
    { name: "Tirage", sets: 1 },
  ]);
  render(<WorkoutScreen workoutId={null} repository={repository} />);
  await screen.findByRole("heading", { name: "Squat" });
  return userEvent.setup();
}

const done = () => screen.queryByRole("button", { name: "Terminer la réorganisation" });

async function enterReorder() {
  const user = await renderSession();
  await user.click(screen.getByRole("button", { name: "Menu de l'application" }));
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByRole("button", { name: "Réorganiser" }));
  await waitFor(() => expect(done()).toHaveFocus());
  return user;
}

const announced = () =>
  screen
    .getAllByRole("status", { hidden: true })
    .map((region) => region.textContent)
    .filter(Boolean);
/** Une annonce arrive 60 ms après l'action : avant ce délai, un silence ne prouve rien. */
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 150)));

describe("mode Réorganiser", () => {
  it("annonce l'entrée, puis la sortie par le bouton", async () => {
    const user = await enterReorder();
    await waitFor(() => expect(announced()).toEqual(["Réorganisation : mode activé"]));
    await user.click(done()!);
    await waitFor(() => expect(announced()).toEqual(["Réorganisation terminée"]));
  });

  it("Échap ne fait rien hors du mode, ni avant ni après", async () => {
    const user = await renderSession();
    await user.keyboard("{Escape}");
    await settle();
    expect(announced()).toEqual([]);

    cleanup();
    const after = await enterReorder();
    await after.click(done()!);
    await waitFor(() => expect(announced()).toEqual(["Réorganisation terminée"]));
    const add = screen.getByRole("button", { name: "+ Exercice" });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Menu de l'application" })).toHaveFocus(),
    );
    add.focus();
    await after.keyboard("{Escape}");
    await settle();
    expect(add).toHaveFocus();
  });

  it("Échap laisse le mode ouvert sous un dialogue, qui se ferme le premier", async () => {
    const user = await enterReorder();
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    document.body.append(dialog);
    await user.keyboard("{Escape}");
    expect(done()).toBeInTheDocument();
    dialog.remove();
    await user.keyboard("{Escape}");
    expect(done()).not.toBeInTheDocument();
  });

  it("laisse le mode ouvert quand un autre composant a déjà traité Échap", async () => {
    const user = await enterReorder();
    const handle = (event: KeyboardEvent) => event.preventDefault();
    document.addEventListener("keydown", handle, true);
    await user.keyboard("{Escape}");
    document.removeEventListener("keydown", handle, true);
    expect(done()).toBeInTheDocument();
  });
});
