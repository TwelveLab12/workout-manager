import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useWakeLock } from "./use-wake-lock";

function stubWakeLock() {
  const release = vi.fn(() => Promise.resolve());
  const request = vi.fn(() => Promise.resolve({ release }));
  Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true });
  return { request, release };
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "wakeLock");
});

describe("useWakeLock", () => {
  it("demande le verrou quand actif et le relâche quand il cesse de l'être", async () => {
    const { request, release } = stubWakeLock();
    const { rerender } = renderHook(({ active }) => useWakeLock(active), {
      initialProps: { active: true },
    });
    expect(request).toHaveBeenCalledWith("screen");
    await Promise.resolve();

    rerender({ active: false });
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("ne demande rien quand inactif", () => {
    const { request } = stubWakeLock();
    renderHook(() => useWakeLock(false));
    expect(request).not.toHaveBeenCalled();
  });

  it("le redemande quand la page redevient visible", () => {
    const { request } = stubWakeLock();
    renderHook(() => useWakeLock(true));
    document.dispatchEvent(new Event("visibilitychange"));
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("ne fait rien si l'API n'existe pas", () => {
    expect(() => renderHook(() => useWakeLock(true))).not.toThrow();
  });
});
