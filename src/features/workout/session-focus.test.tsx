import "fake-indexeddb/auto";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import type { Workout } from "@/domain/workout";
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
  vi.mocked(Element.prototype.scrollIntoView).mockClear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  database.close();
});

/** Squat (3 séries), pause de 2:00, Tirage (1 série), Curl (1 série). */
async function renderSession() {
  const repository = new DexieWorkoutRepository(database);
  const workout = await seedSession(
    repository,
    [
      { name: "Squat", sets: 3 },
      { name: "Tirage", sets: 1 },
      { name: "Curl", sets: 1 },
    ],
    { restSec: 120 },
  );
  render(<WorkoutScreen workoutId={null} repository={repository} />);
  await screen.findByRole("heading", { name: "Squat" });
  return { user: userEvent.setup(), ...idsOf(workout) };
}

function idsOf({ items }: Workout) {
  const [squat, rest, row, curl] = items;
  if (squat?.type !== "exercise" || !rest || !row || !curl) throw new Error("fixture");
  const sets = squat.sets.map((set) => set.id);
  return { squat: squat.id, sets, rest: rest.id, row: row.id, curl: curl.id };
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const menuButton = () => button("Menu de l'application");
const focusKey = () => document.activeElement?.getAttribute("data-focus");
const expectFocus = (key: string) => waitFor(() => expect(focusKey()).toBe(key));

/** Deux images : de quoi laisser passer un déplacement de focus, qui attend la suivante. */
const frames = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );

const noDialog = () => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

async function addExercise(user: UserEvent, name: string) {
  await user.click(button("+ Exercice"));
  await user.type(await screen.findByLabelText("Nom de l'exercice"), name);
  await user.click(await screen.findByRole("button", { name: new RegExp(`Créer « ${name} »`) }));
  await user.click(await screen.findByRole("button", { name: "Ajouter à la séance" }));
}

async function deleteExercise(user: UserEvent, name: string) {
  await user.click(button(`Modifier l'exercice ${name}`));
  await user.click(await screen.findByRole("button", { name: "Supprimer l'exercice" }));
  await noDialog();
}

/** Ouvre la feuille d'un exercice puis la referme sans rien changer. */
async function openAndCloseExercise(user: UserEvent, name: string) {
  await user.click(button(`Modifier l'exercice ${name}`));
  await screen.findByRole("dialog");
  await user.keyboard("{Escape}");
  await noDialog();
}

describe("focus après une suppression", () => {
  it("une série du milieu : la suivante", async () => {
    const { user, sets } = await renderSession();
    await user.click(button("Supprimer la série 2 de Squat"));
    await expectFocus(`set:${sets[2]}`);
  });

  it("la seule série d'un exercice : « + Série » de cet exercice", async () => {
    const { user, row } = await renderSession();
    await user.click(button("Supprimer la série 1 de Tirage"));
    await expectFocus(`add-set:${row}`);
  });

  it("un exercice du milieu : le suivant", async () => {
    const { user, curl } = await renderSession();
    await deleteExercise(user, "Tirage");
    await expectFocus(`exercise:${curl}`);
  });

  it("le dernier exercice : le précédent", async () => {
    const { user, row } = await renderSession();
    await deleteExercise(user, "Curl");
    await expectFocus(`exercise:${row}`);
  });
});

describe("focus après une annulation", () => {
  it("une série revient : son bouton", async () => {
    const { user, sets } = await renderSession();
    await user.click(button("Supprimer la série 2 de Squat"));
    await user.click(await screen.findByRole("button", { name: "Annuler" }));
    await expectFocus(`set:${sets[1]}`);
  });

  it("un exercice revient : son bouton de modification", async () => {
    const { user, row } = await renderSession();
    await deleteExercise(user, "Tirage");
    await user.click(await screen.findByRole("button", { name: "Annuler" }));
    await expectFocus(`exercise:${row}`);
  });

  it("une pause revient : sa durée", async () => {
    const { user, rest } = await renderSession();
    await user.click(button("Supprimer la pause"));
    await user.click(await screen.findByRole("button", { name: "Annuler" }));
    await expectFocus(`rest:${rest}`);
  });
});

describe("focus à la fermeture d'une feuille", () => {
  it("revient au bouton du menu, même après une autre feuille", async () => {
    const { user } = await renderSession();
    await openAndCloseExercise(user, "Curl");
    await waitFor(() => expect(button("Modifier l'exercice Curl")).toHaveFocus());
    await user.click(menuButton());
    await user.click(await screen.findByRole("button", { name: /Enregistrer comme routine/ }));
    await screen.findByLabelText(/Nom de la routine/);
    await user.keyboard("{Escape}");
    await noDialog();
    await waitFor(() => expect(menuButton()).toHaveFocus());
  });

  it("revient au bouton d'ouverture, pas à une série supprimée avant", async () => {
    const { user, curl } = await renderSession();
    await user.click(button("Supprimer la série 2 de Squat"));
    await frames();
    await openAndCloseExercise(user, "Curl");
    await frames();
    await expectFocus(`exercise:${curl}`);
  });

  it("revient au bouton d'ouverture, pas à un exercice supprimé avant", async () => {
    const { user, squat, curl } = await renderSession();
    await deleteExercise(user, "Tirage");
    await expectFocus(`exercise:${curl}`);
    await openAndCloseExercise(user, "Squat");
    await frames();
    await expectFocus(`exercise:${squat}`);
  });

  it("revient au premier bouton quand une feuille en ouvre une autre", async () => {
    const { user } = await renderSession();
    await user.click(button("+ Exercice"));
    await user.type(await screen.findByLabelText("Nom de l'exercice"), "Fentes");
    await user.click(await screen.findByRole("button", { name: /Créer « Fentes »/ }));
    await screen.findByRole("button", { name: "Ajouter à la séance" });
    await user.keyboard("{Escape}");
    await noDialog();
    await expectFocus("add-exercise");
  });
});

describe("annonces qui accompagnent un déplacement de focus", () => {
  it("reprendre la séance", async () => {
    const { user } = await renderSession();
    await user.click(button("Terminer"));
    await user.click(await screen.findByRole("button", { name: "Reprendre" }));
    expect(await screen.findByText("Séance reprise")).toBeInTheDocument();
    await expectFocus("finish");
  });

  it("quitter la réorganisation par Échap", async () => {
    const { user } = await renderSession();
    await user.click(menuButton());
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Réorganiser" }));
    await expectFocus("reorder-done");
    await noDialog();
    await user.keyboard("{Escape}");
    expect(await screen.findByText("Réorganisation terminée")).toBeInTheDocument();
    await expectFocus("app-menu");
  });
});

describe("défilement", () => {
  it("jusqu'en bas de la page, l'exercice ajouté compris", async () => {
    // jsdom ne calcule aucune hauteur : 100 par exercice affiché.
    const height = vi
      .spyOn(Element.prototype, "scrollHeight", "get")
      .mockImplementation(() => 100 * document.querySelectorAll("main h2").length);
    onTestFinished(() => height.mockRestore());
    const { user } = await renderSession();
    await addExercise(user, "Fentes");
    await waitFor(() =>
      expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 400 })),
    );
    expect(window.scrollTo).toHaveBeenCalledOnce();
  });

  it("jusqu'à la série visée, une fois que le plein écran lui a rendu le focus", async () => {
    const { user, sets } = await renderSession();
    const focusedWhenScrolling: unknown[] = [];
    vi.mocked(Element.prototype.scrollIntoView).mockImplementation(() =>
      focusedWhenScrolling.push(focusKey()),
    );
    onTestFinished(() => void vi.mocked(Element.prototype.scrollIntoView).mockReset());
    await user.click(button("Mode série par série"));
    await screen.findByRole("dialog");
    await user.click(button("Quitter le mode série par série"));
    await waitFor(() => expect(focusedWhenScrolling).toEqual([`validate:${sets[0]}`]));
  });
});

describe.each([
  { reduce: true, behavior: "auto" },
  { reduce: false, behavior: "smooth" },
])("défilement, mouvement réduit : $reduce", ({ reduce, behavior }) => {
  beforeEach(() =>
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: reduce && query.includes("prefers-reduced-motion: reduce"),
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );

  it("jusqu'à l'exercice ajouté", async () => {
    const { user } = await renderSession();
    await addExercise(user, "Fentes");
    await waitFor(() =>
      expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ behavior })),
    );
  });

  it("jusqu'à la série visée en quittant le plein écran", async () => {
    const { user, sets } = await renderSession();
    await user.click(button("Mode série par série"));
    await screen.findByRole("dialog");
    await user.click(button("Quitter le mode série par série"));
    await expectFocus(`validate:${sets[0]}`);
    await waitFor(() =>
      expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: "center", behavior }),
    );
  });
});
