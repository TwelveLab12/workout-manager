import "fake-indexeddb/auto";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { repository, setupSessionDatabase } from "@/test/session-database";
import { seedSession } from "@/test/session-fixture";
import { announcements, button, openMenu, settle } from "@/test/session-screen";
import { WorkoutScreen } from "./workout-screen";

vi.mock("@/lib/repositories/get-workout-repository", () => import("@/test/session-database"));

setupSessionDatabase();

async function renderSession() {
  await seedSession(repository, [
    { name: "Squat", sets: 2 },
    { name: "Tirage", sets: 1 },
  ]);
  render(<WorkoutScreen workoutId={null} repository={repository} />);
  await screen.findByRole("heading", { name: "Squat" });
  return userEvent.setup();
}

const doneButton = () => screen.queryByRole("button", { name: "Terminer la réorganisation" });

async function enterReorder() {
  const user = await renderSession();
  const menu = await openMenu(user);
  await user.click(within(menu).getByRole("button", { name: "Réorganiser" }));
  await waitFor(() => expect(doneButton()).toHaveFocus());
  return user;
}

describe("mode Réorganiser", () => {
  it("annonce l'entrée, puis la sortie par le bouton", async () => {
    const user = await enterReorder();
    await waitFor(() => expect(announcements()).toEqual(["Réorganisation : mode activé"]));
    await user.click(doneButton()!);
    await waitFor(() => expect(announcements()).toEqual(["Réorganisation terminée"]));
  });

  it("Échap ne fait rien hors du mode, ni avant ni après", async () => {
    const user = await renderSession();
    await user.keyboard("{Escape}");
    await settle();
    expect(announcements()).toEqual([]);

    cleanup();
    const after = await enterReorder();
    await after.click(doneButton()!);
    await waitFor(() => expect(announcements()).toEqual(["Réorganisation terminée"]));
    const add = button("+ Exercice");
    await waitFor(() => expect(button("Menu de l'application")).toHaveFocus());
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
    expect(doneButton()).toBeInTheDocument();
    dialog.remove();
    await user.keyboard("{Escape}");
    expect(doneButton()).not.toBeInTheDocument();
  });

  it("laisse le mode ouvert quand un autre composant a déjà traité Échap", async () => {
    const user = await enterReorder();
    const handle = (event: KeyboardEvent) => event.preventDefault();
    document.addEventListener("keydown", handle, true);
    await user.keyboard("{Escape}");
    document.removeEventListener("keydown", handle, true);
    expect(doneButton()).toBeInTheDocument();
  });
});
