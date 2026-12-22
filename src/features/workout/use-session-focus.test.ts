import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSessionFocus } from "./use-session-focus";

beforeEach(() => {
  document.body.innerHTML = ["app-menu", "a", "b", "add-exercise"]
    .map((key) => `<button data-focus="${key}"></button>`)
    .join("");
});
afterEach(() => {
  document.body.innerHTML = "";
});

const focusTarget = (key: string) => document.querySelector<HTMLElement>(`[data-focus="${key}"]`)!;
const setup = (sheetOpen = false) =>
  renderHook((props: { sheetOpen: boolean }) => useSessionFocus(props), {
    initialProps: { sheetOpen },
  });
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

describe("sans feuille ouverte", () => {
  it("pose le focus à l'image suivante, sinon sur « + Exercice »", async () => {
    const { result } = setup();
    result.current.moveFocusTo(["absent", "b"]);
    expect(document.body).toHaveFocus();
    await frame();
    expect(focusTarget("b")).toHaveFocus();

    result.current.moveFocusTo(["absent"]);
    await frame();
    expect(focusTarget("add-exercise")).toHaveFocus();
  });

  it("fait défiler jusqu'à la cible, sauf avec `preventScroll`", async () => {
    const { result } = setup();
    const focus = vi.spyOn(focusTarget("b"), "focus");
    result.current.moveFocusTo(["b"]);
    await frame();
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: false });
    result.current.moveFocusTo(["b"], { preventScroll: true });
    await frame();
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
  });

  it("annuler une suppression ramène à ce qui avait été supprimé", async () => {
    const { result } = setup();
    result.current.moveFocusAfterRemoval({ focusKeys: ["a"], focusKeysIfUndone: ["absent", "b"] });
    await frame();
    expect(focusTarget("a")).toHaveFocus();
    result.current.moveFocusAfterUndo();
    await frame();
    expect(focusTarget("b")).toHaveFocus();
  });

  it("une fois le focus posé, la feuille suivante rend le focus au bouton qui l'ouvre", async () => {
    const { result } = setup();
    result.current.moveFocusTo(["b"]);
    await frame();
    focusTarget("a").focus();
    result.current.rememberOpener();
    expect(result.current.getReturnFocus()).toBe(focusTarget("a"));
  });
});

describe("avec une feuille ouverte", () => {
  it("laisse le focus dans la feuille, puis le donne à sa fermeture, une seule fois", async () => {
    const { result, rerender } = setup();
    focusTarget("a").focus();
    result.current.rememberOpener();
    rerender({ sheetOpen: true });

    result.current.moveFocusTo(["b"]);
    await frame();
    expect(focusTarget("a")).toHaveFocus();
    expect(result.current.getReturnFocus()).toBe(focusTarget("b"));
    expect(result.current.getReturnFocus()).toBe(focusTarget("a"));
  });

  it("retient le premier bouton quand une feuille en ouvre une autre", () => {
    const { result, rerender } = setup();
    focusTarget("a").focus();
    result.current.rememberOpener();
    rerender({ sheetOpen: true });
    focusTarget("b").focus();
    result.current.rememberOpener();
    expect(result.current.getReturnFocus()).toBe(focusTarget("a"));
  });
});

it("une feuille ouverte depuis le menu rend le focus au bouton du menu", () => {
  const { result } = setup();
  focusTarget("a").focus();
  result.current.rememberMenu();
  expect(result.current.getReturnFocus()).toBe(focusTarget("app-menu"));
});
