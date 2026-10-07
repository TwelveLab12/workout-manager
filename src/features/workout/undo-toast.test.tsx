import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { a11yViolations } from "@/test/a11y";
import { UndoToast } from "./undo-toast";
import type { UndoState } from "./use-workout-session";

const undoState = (id = 1): UndoState => ({
  message: "Série supprimée",
  id,
  snapshot: {
    id: "w",
    date: "2026-10-07",
    items: [],
    createdAt: "2026-10-07T12:00:00.000Z",
    updatedAt: "2026-10-07T12:00:00.000Z",
    deletedAt: null,
  },
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup(undo: UndoState | null = undoState()) {
  const onUndo = vi.fn();
  const onDismiss = vi.fn();
  const view = render(<UndoToast undo={undo} onUndo={onUndo} onDismiss={onDismiss} />);
  return { onUndo, onDismiss, ...view };
}

describe("UndoToast : affichage", () => {
  it("garde sa région d'état dans la page même sans message, pour que l'apparition soit annoncée", () => {
    setup(null);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("affiche le message et « Annuler »", () => {
    const { onUndo } = setup();
    expect(screen.getByRole("status")).toHaveTextContent("Série supprimée");
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it("annonce le raccourci clavier", () => {
    setup();
    expect(screen.getByRole("button", { name: "Annuler" })).toHaveAttribute(
      "aria-keyshortcuts",
      "Control+Z Meta+Z",
    );
  });

  it("n'a aucune violation détectable", async () => {
    vi.useRealTimers();
    const { container } = setup();
    expect(await a11yViolations(container)).toEqual([]);
  });
});

describe("UndoToast : délai (WCAG 2.2.1)", () => {
  it("s'efface au bout de 8 s pour qui utilise le pointeur", () => {
    const { onDismiss } = setup();
    act(() => void vi.advanceTimersByTime(7_900));
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(200));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("est suspendu tant que le focus est sur « Annuler », puis reprend", () => {
    const { onDismiss } = setup();
    const button = screen.getByRole("button", { name: "Annuler" });
    act(() => button.focus());
    act(() => void vi.advanceTimersByTime(60_000));
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => button.blur());
    act(() => void vi.advanceTimersByTime(8_100));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("est suspendu au survol du bouton", () => {
    const { onDismiss } = setup();
    const button = screen.getByRole("button", { name: "Annuler" });
    fireEvent.pointerEnter(button);
    act(() => void vi.advanceTimersByTime(60_000));
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it("ne s'efface plus dès que le clavier est utilisé, et reprend au pointeur", () => {
    const { onDismiss } = setup();
    fireEvent.keyDown(document.body, { key: "Tab" });
    act(() => void vi.advanceTimersByTime(60_000));
    expect(onDismiss).not.toHaveBeenCalled();

    fireEvent.pointerDown(document.body);
    act(() => void vi.advanceTimersByTime(8_100));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("repart de zéro à chaque nouveau changement annulable", () => {
    const { onDismiss, rerender } = setup(undoState(1));
    act(() => void vi.advanceTimersByTime(6_000));
    rerender(<UndoToast undo={undoState(2)} onUndo={vi.fn()} onDismiss={onDismiss} />);
    act(() => void vi.advanceTimersByTime(6_000));
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(2_100));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe("UndoToast : Ctrl/⌘+Z", () => {
  it("annule depuis n'importe où dans la page", () => {
    const { onUndo } = setup();
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    fireEvent.keyDown(document.body, { key: "z", metaKey: true });
    expect(onUndo).toHaveBeenCalledTimes(2);
  });

  it("laisse Ctrl+Z aux champs de saisie (annuler la frappe)", async () => {
    vi.useRealTimers();
    const { onUndo } = setup();
    const field = document.createElement("input");
    document.body.appendChild(field);
    await userEvent.setup().click(field);
    await userEvent.keyboard("{Control>}z{/Control}");
    expect(onUndo).not.toHaveBeenCalled();
    field.remove();
  });

  it("ne fait rien sans changement à annuler, ni avec Maj (rétablir)", () => {
    const none = setup(null);
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    expect(none.onUndo).not.toHaveBeenCalled();
    none.unmount();

    const some = setup();
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true, shiftKey: true });
    expect(some.onUndo).not.toHaveBeenCalled();
  });
});
