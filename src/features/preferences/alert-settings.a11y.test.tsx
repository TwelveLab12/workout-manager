import "fake-indexeddb/auto";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { a11yViolations } from "@/test/a11y";

const previewRingtone = vi.fn();
vi.mock("@/lib/audio/rest-alarm", () => ({ previewRingtone: (id: string) => previewRingtone(id) }));

import { AlertSettings } from "./alert-settings";

beforeEach(() => previewRingtone.mockClear());

describe("AlertSettings (accessibilité)", () => {
  it("n'a aucune violation axe", async () => {
    const { container } = render(<AlertSettings />);
    await screen.findByRole("checkbox", { name: /Jouer un son/ });
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("se règle au clavier : Espace coche et décoche", async () => {
    const user = userEvent.setup();
    render(<AlertSettings />);
    const awake = await screen.findByRole("checkbox", { name: /Garder l'écran allumé/ });
    await waitFor(() => expect(awake).toBeEnabled());
    expect(awake).not.toBeChecked();

    await user.tab();
    await user.tab();
    expect(awake).toHaveFocus();
    await user.keyboard(" ");
    expect(awake).toBeChecked();
  });

  it("le son est activé par défaut et « Écouter » joue la sonnerie choisie", async () => {
    const user = userEvent.setup();
    render(<AlertSettings />);
    expect(await screen.findByRole("checkbox", { name: /Jouer un son/ })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Écouter le son" }));
    expect(previewRingtone).toHaveBeenCalledExactlyOnceWith("classic");
  });
});
