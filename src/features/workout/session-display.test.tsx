import "fake-indexeddb/auto";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
let repository: DexieWorkoutRepository;

beforeEach(() => {
  database = new WorkoutDatabase(crypto.randomUUID());
  holder.database = database;
  repository = new DexieWorkoutRepository(database);
  window.scrollTo = vi.fn();
});
afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  // Une lecture passe après les écritures en cours : aucune ne finit après la fin du fichier.
  await repository.list();
  database.close();
});

const ALL = ["Squat", "Tirage", "Gainage"];

/** Une séance d'une série par exercice ; `today` l'ouvre comme séance du jour. */
async function renderSession(names = ALL, changes: Partial<Workout> = {}, today = false) {
  const seeded = await seedSession(
    repository,
    names.map((name) => ({ name, sets: 1 })),
  );
  await repository.save({ ...seeded, ...changes });
  const view = render(
    <WorkoutScreen workoutId={today ? null : seeded.id} repository={repository} />,
  );
  await screen.findByText(names[0] ?? "Aucun exercice");
  return { ...view, user: userEvent.setup() };
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
/** Chaque champ de saisie a aussi sa zone d'alerte, vide : on cherche par le texte. */
const expectAlert = async (text: RegExp) =>
  expect(await screen.findByText(text)).toHaveAttribute("role", "alert");
async function open(user: UserEvent, name: string) {
  await user.click(button(name));
  return screen.findByRole("dialog");
}
/** « Terminer » pendant qu'une feuille est ouverte : elle cache le reste de l'écran. */
const finishBehindSheet = () => fireEvent.click(screen.getByText("Terminer"));

describe("messages d'erreur", () => {
  it("dit que l'appareil n'enregistre plus", async () => {
    const { user } = await renderSession();
    vi.spyOn(repository, "save").mockRejectedValue(new Error("plein"));
    await user.click(button("Valider la série 1 de Squat"));
    await expectAlert(/n'ont pas pu être enregistrées/);
  });

  it("dit qu'une séance terminée ne se modifie plus", async () => {
    const { user } = await renderSession();
    const dialog = await open(user, "Modifier l'exercice Squat");
    finishBehindSheet();
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    await expectAlert(/^Cette séance est terminée/);
  });

  it("dit qu'une pause doit rester entre deux exercices", async () => {
    const { user } = await renderSession(["Squat", "Tirage"]);
    const add = await open(user, "+ Exercice");
    await user.click(await within(add).findByRole("button", { name: /^Squat/ }));
    const dialog = await open(user, "+ Repos");
    await user.click(within(dialog).getByRole("radio", { name: "Tirage → Squat" }));
    // Le raccourci retire le deuxième Squat derrière la feuille, qui propose une pause juste avant.
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    await user.click(within(dialog).getByRole("button", { name: "Ajouter la pause" }));
    await expectAlert(/une pause doit rester entre deux exercices/);
  });
});

describe("séance terminée", () => {
  const ended = { endedAt: "2026-10-07T13:00:00.000Z" };

  it("une séance passée mène à l'historique, une seule fois", async () => {
    await renderSession(ALL, ended);
    const section = screen.getByRole("region", { name: "Séance terminée" });
    expect(within(section).getAllByRole("link")).toHaveLength(1);
    expect(within(section).getByRole("link", { name: "Historique" })).toHaveAttribute(
      "href",
      "/historique",
    );
    expect(screen.queryByRole("button", { name: "Nouvelle séance" })).not.toBeInTheDocument();
  });

  it("la séance du jour propose une nouvelle séance et l'historique", async () => {
    const { user } = await renderSession(ALL, {}, true);
    await user.click(button("Terminer"));
    expect(button("Nouvelle séance")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voir l'historique" })).toBeInTheDocument();
  });
});

describe("séance vide", () => {
  const start = () => screen.getByText(/Ajoute ton premier exercice/);
  const link = () => screen.queryByRole("link", { name: "Partir d'une routine" });

  it("propose de partir d'une routine", async () => {
    await renderSession([]);
    expect(start()).toHaveTextContent(/pour commencer la séance\.$/);
    expect(link()).toHaveAttribute("href", "/routines");
    expect(within(screen.getByRole("main")).queryByRole("list")).not.toBeInTheDocument();
  });

  it("ne dit plus rien dès qu'il y a un exercice", async () => {
    await renderSession();
    expect(within(screen.getByRole("main")).getAllByRole("list")[0]).toBeInTheDocument();
    expect(screen.queryByText("Aucun exercice")).not.toBeInTheDocument();
  });

  it("une routine ne part pas d'une autre routine", async () => {
    await renderSession([], { template: true });
    expect(start()).toHaveTextContent(/pour commencer la routine\.$/);
    expect(link()).not.toBeInTheDocument();
  });
});

it("le menu d'une routine ne propose pas de l'enregistrer comme routine", async () => {
  const { user } = await renderSession(ALL, { template: true });
  const menu = await open(user, "Menu de l'application");
  expect(within(menu).getByRole("button", { name: "Réorganiser" })).toBeInTheDocument();
  expect(within(menu).queryByRole("button", { name: /Enregistrer/ })).not.toBeInTheDocument();
});

describe("consigne sous la liste", () => {
  const swipe = () => screen.queryByText(/^Glisse une série vers la gauche/);
  const reorder = () => screen.queryByText(/^Glisse la poignée/);

  it("change pendant la réorganisation", async () => {
    const { user } = await renderSession();
    expect(swipe()).toBeInTheDocument();
    expect(reorder()).not.toBeInTheDocument();
    await user.click(button("Menu de l'application"));
    await user.click(await screen.findByRole("button", { name: "Réorganiser" }));
    expect(reorder()).toBeInTheDocument();
    expect(swipe()).not.toBeInTheDocument();
  });

  it("disparaît d'une séance terminée", async () => {
    const { user } = await renderSession();
    await user.click(button("Terminer"));
    expect(swipe()).not.toBeInTheDocument();
  });
});

describe("plein écran", () => {
  const OPEN = "Mode série par série";

  it("n'est pas proposé dans une routine", async () => {
    await renderSession(ALL, { template: true });
    expect(button("+ Repos")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: OPEN })).not.toBeInTheDocument();
  });

  it("toutes les séries validées, le quitter annonce la dernière", async () => {
    const { user } = await renderSession(["Squat"]);
    await user.click(button("Valider la série 1 de Squat"));
    await open(user, OPEN);
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.getByText("Série 1 de Squat, dernière série")).toBeInTheDocument(),
    );
  });
});

describe("autour de la séance", () => {
  it("rend son titre à la page en partant", async () => {
    document.title = "Avant";
    const { unmount } = await renderSession();
    await waitFor(() => expect(document.title).toMatch(/^Séance du /));
    unmount();
    expect(document.title).toBe("Avant");
  });

  it("retire « Annuler » au bout de 8 secondes", async () => {
    await renderSession();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.click(button("Supprimer la série 1 de Squat"));
    expect(button("Annuler")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(8000));
    expect(screen.queryByRole("button", { name: "Annuler" })).not.toBeInTheDocument();
  });
});
