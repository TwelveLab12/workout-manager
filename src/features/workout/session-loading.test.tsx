import "fake-indexeddb/auto";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { seedSession } from "@/test/session-fixture";
import { WorkoutScreen, WorkoutScreenFallback } from "./workout-screen";

const holder = vi.hoisted(() => ({ database: undefined as unknown }));
vi.mock("@/lib/repositories/get-workout-repository", () => ({
  getWorkoutRepository: () => new DexieWorkoutRepository(holder.database as WorkoutDatabase),
  getWorkoutDatabase: () => holder.database,
}));
// L'écran de séance est la page d'accueil.
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  usePathname: () => "/",
}));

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
  vi.restoreAllMocks();
  database.close();
});

/** La lecture des séances ne répond jamais : l'écran reste en chargement. */
function neverRead() {
  vi.spyOn(repository, "list").mockReturnValue(new Promise(() => {}));
  vi.spyOn(repository, "get").mockReturnValue(new Promise(() => {}));
}
const main = () => screen.getByRole("main");
const title = () => screen.getByRole("heading", { level: 1 });
const expectLoading = () =>
  expect(within(main()).getByRole("status")).toHaveTextContent("Chargement…");
/** La destination marquée « page courante » dans le menu, s'il y en a une. */
async function currentPage() {
  await userEvent.click(screen.getByRole("button", { name: "Menu de l'application" }));
  const menu = await screen.findByRole("dialog");
  const link = within(menu)
    .getAllByRole("link")
    .find((candidate) => candidate.getAttribute("aria-current") === "page");
  return link?.textContent;
}

describe("pendant le chargement", () => {
  it("la séance du jour : son titre, sa place dans le menu", async () => {
    neverRead();
    render(<WorkoutScreen workoutId={null} repository={repository} />);
    expectLoading();
    expect(main()).toHaveAttribute("id", "contenu");
    expect(title()).toHaveTextContent("Séance du jour");
    expect(await currentPage()).toBe("Séance du jour");
  });

  it("une séance passée : son titre, aucune place dans le menu", async () => {
    neverRead();
    render(<WorkoutScreen workoutId="passee" repository={repository} />);
    expectLoading();
    expect(title()).toHaveTextContent("Séance passée");
    expect(await currentPage()).toBeUndefined();
  });

  it("une routine neuve : le titre du bouton qui l'a ouverte", () => {
    neverRead();
    render(<WorkoutScreen workoutId="neuve" newTemplate repository={repository} />);
    expectLoading();
    expect(title()).toHaveTextContent("Nouvelle routine");
  });

  it("avant le premier rendu : un titre et un repère principal", () => {
    render(<WorkoutScreenFallback />);
    expectLoading();
    expect(main()).toHaveAttribute("id", "contenu");
    expect(title()).toHaveTextContent("Séance du jour");
  });
});

describe("lecture impossible", () => {
  it("le dit, et « Réessayer » relit", async () => {
    vi.spyOn(repository, "list").mockRejectedValueOnce(new Error("illisible"));
    render(<WorkoutScreen workoutId={null} repository={repository} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/n'ont pas pu être lues/);
    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(await screen.findByText("Aucun exercice")).toBeInTheDocument();
  });
});

describe("changer de séance", () => {
  it("repart du début : une feuille ouverte se ferme, la nouvelle séance se charge", async () => {
    const first = await seedSession(repository, [{ name: "Squat", sets: 1 }]);
    const second = await seedSession(repository, [{ name: "Tirage", sets: 1 }]);
    const { rerender } = render(<WorkoutScreen workoutId={first.id} repository={repository} />);
    await userEvent.click(await screen.findByRole("button", { name: "Modifier l'exercice Squat" }));
    await screen.findByRole("dialog");
    rerender(<WorkoutScreen workoutId={second.id} repository={repository} />);
    expectLoading();
    expect(await screen.findByRole("heading", { name: "Tirage" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("une routine neuve repart du début aussi, sous le même identifiant", async () => {
    const { rerender } = render(<WorkoutScreen workoutId="neuve" repository={repository} />);
    await screen.findByText(/n'existe pas sur cet appareil/);
    rerender(<WorkoutScreen workoutId="neuve" newTemplate repository={repository} />);
    expectLoading();
    expect(await screen.findByText("Aucun exercice")).toBeInTheDocument();
  });
});
