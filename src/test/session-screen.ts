import { act, screen, waitFor } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { expect } from "vitest";

// Gestes et lectures communs aux tests de l'écran de séance.

export const button = (name: string | RegExp) => screen.getByRole("button", { name });

/** Ouvre une feuille, un menu ou le plein écran par le premier bouton de ce nom. */
export async function openDialog(user: UserEvent, name: string | RegExp) {
  await user.click(screen.getAllByRole("button", { name })[0]!);
  return screen.findByRole("dialog");
}

export const openMenu = (user: UserEvent) => openDialog(user, "Menu de l'application");

export const expectNoDialog = () =>
  waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

export async function closeDialog(user: UserEvent) {
  await user.keyboard("{Escape}");
  await expectNoDialog();
}

/** Ce que disent les régions d'annonce : celle de l'écran, et sa copie en plein écran. */
export const announcements = () =>
  screen
    .getAllByRole("status", { hidden: true })
    .filter((region) => region.tagName === "P")
    .map((region) => region.textContent)
    .filter(Boolean);

/**
 * Laisse passer une annonce (60 ms après l'action) ou une lecture de la base : avant ce délai, un
 * silence ne prouve rien.
 */
export const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 150)));
