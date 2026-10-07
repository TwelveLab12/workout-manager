import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAnnouncer } from "./use-announcer";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("useAnnouncer", () => {
  it("est vide au départ", () => {
    expect(renderHook(() => useAnnouncer()).result.current.message).toBe("");
  });

  it("pose le message après un court délai", () => {
    const { result } = renderHook(() => useAnnouncer());
    act(() => result.current.announce("Repos terminé"));
    expect(result.current.message).toBe("");
    act(() => void vi.advanceTimersByTime(100));
    expect(result.current.message).toBe("Repos terminé");
  });

  it("vide la région avant de répéter le même texte, pour qu'il soit annoncé de nouveau", () => {
    const { result } = renderHook(() => useAnnouncer());
    const seen: string[] = [];
    act(() => result.current.announce("Repos terminé"));
    act(() => void vi.advanceTimersByTime(100));
    seen.push(result.current.message);

    act(() => result.current.announce("Repos terminé"));
    seen.push(result.current.message); // vidé entre les deux
    act(() => void vi.advanceTimersByTime(100));
    seen.push(result.current.message);

    expect(seen).toEqual(["Repos terminé", "", "Repos terminé"]);
  });

  it("ne garde que la dernière annonce quand elles s'enchaînent", () => {
    const { result } = renderHook(() => useAnnouncer());
    act(() => {
      result.current.announce("Première");
      result.current.announce("Seconde");
    });
    act(() => void vi.advanceTimersByTime(100));
    expect(result.current.message).toBe("Seconde");
  });
});
