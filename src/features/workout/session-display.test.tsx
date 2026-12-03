import "fake-indexeddb/auto";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Workout } from "@/domain/workout";
import { repository, setupSessionDatabase } from "@/test/session-database";
import { seedSession } from "@/test/session-fixture";
import { button, openDialog, openMenu } from "@/test/session-screen";
import { WorkoutScreen } from "./workout-screen";

vi.mock("@/lib/repositories/get-workout-repository", () => import("@/test/session-database"));

setupSessionDatabase();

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

/** Chaque champ de saisie a aussi sa zone d'alerte, vide : on cherche par le texte. */
const expectAlert = async (text: RegExp) =>
  expect(await screen.findByText(text)).toHaveAttribute("role", "alert");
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
    const dialog = await openDialog(user, "Modifier l'exercice Squat");
    finishBehindSheet();
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    await expectAlert(/^Cette séance est terminée/);
  });

  it("dit qu'une pause doit rester entre deux exercices", async () => {
    const { user } = await renderSession(["Squat", "Tirage"]);
    const add = await openDialog(user, "+ Exercice");
    await user.click(await within(add).findByRole("button", { name: /^Squat/ }));
    const dialog = await openDialog(user, "+ Repos");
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
    expect(screen.getByRole("link", { name: "Voir l'historique" })).toHaveAttribute(
      "href",
      "/historique",
    );
  });
});

describe("séance vide", () => {
  const emptyMessage = () => screen.getByText(/Ajoute ton premier exercice/);
  const templatesLink = () => screen.queryByRole("link", { name: "Partir d'une routine" });

  it("propose de partir d'une routine", async () => {
    await renderSession([]);
    expect(emptyMessage()).toHaveTextContent(/pour commencer la séance\.$/);
    expect(templatesLink()).toHaveAttribute("href", "/routines");
    expect(within(screen.getByRole("main")).queryByRole("list")).not.toBeInTheDocument();
  });

  it("ne dit plus rien dès qu'il y a un exercice", async () => {
    await renderSession();
    expect(within(screen.getByRole("main")).getAllByRole("list")[0]).toBeInTheDocument();
    expect(screen.queryByText("Aucun exercice")).not.toBeInTheDocument();
  });

  it("une routine ne part pas d'une autre routine", async () => {
    await renderSession([], { template: true });
    expect(emptyMessage()).toHaveTextContent(/pour commencer la routine\.$/);
    expect(templatesLink()).not.toBeInTheDocument();
  });
});

it("le menu d'une routine ne propose pas de l'enregistrer comme routine", async () => {
  const { user } = await renderSession(ALL, { template: true });
  const menu = await openMenu(user);
  expect(within(menu).getByRole("button", { name: "Réorganiser" })).toBeInTheDocument();
  expect(within(menu).queryByRole("button", { name: /Enregistrer/ })).not.toBeInTheDocument();
});

describe("consigne sous la liste", () => {
  const swipeHint = () => screen.queryByText(/^Glisse une série vers la gauche/);
  const reorderHint = () => screen.queryByText(/^Glisse la poignée/);

  it("change pendant la réorganisation", async () => {
    const { user } = await renderSession();
    expect(swipeHint()).toBeInTheDocument();
    expect(reorderHint()).not.toBeInTheDocument();
    await openMenu(user);
    await user.click(await screen.findByRole("button", { name: "Réorganiser" }));
    expect(reorderHint()).toBeInTheDocument();
    expect(swipeHint()).not.toBeInTheDocument();
  });

  it("disparaît d'une séance terminée", async () => {
    const { user } = await renderSession();
    await user.click(button("Terminer"));
    expect(swipeHint()).not.toBeInTheDocument();
  });
});

describe("plein écran", () => {
  const FULLSCREEN = "Mode série par série";

  it("n'est pas proposé dans une routine", async () => {
    await renderSession(ALL, { template: true });
    expect(button("+ Repos")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: FULLSCREEN })).not.toBeInTheDocument();
  });

  it("toutes les séries validées, le quitter annonce la dernière", async () => {
    const { user } = await renderSession(["Squat"]);
    await user.click(button("Valider la série 1 de Squat"));
    await openDialog(user, FULLSCREEN);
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
