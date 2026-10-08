import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRestTimer } from "./use-rest-timer";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("useRestTimer", () => {
  it("est à l'arrêt au départ", () => {
    const { result } = renderHook(() => useRestTimer());
    expect(result.current).toMatchObject({ runningId: null, remaining: 0 });
  });

  it("décompte les secondes d'une pause", () => {
    const { result } = renderHook(() => useRestTimer());
    act(() => result.current.start("r1", 90));
    expect(result.current).toMatchObject({ runningId: "r1", remaining: 90 });

    act(() => void vi.advanceTimersByTime(30_000));
    expect(result.current.remaining).toBe(60);
  });

  it("se termine à zéro, rend la main et prévient une seule fois", () => {
    const onFinish = vi.fn();
    const { result } = renderHook(() => useRestTimer(onFinish));
    act(() => result.current.start("r1", 5));

    act(() => void vi.advanceTimersByTime(4_000));
    expect(onFinish).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1_500));
    expect(result.current).toMatchObject({ runningId: null, remaining: 0 });
    expect(onFinish).toHaveBeenCalledTimes(1);
    act(() => void vi.advanceTimersByTime(10_000));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it("s'arrête à la demande sans prévenir", () => {
    const onFinish = vi.fn();
    const { result } = renderHook(() => useRestTimer(onFinish));
    act(() => result.current.start("r1", 60));
    act(() => result.current.stop());
    act(() => void vi.advanceTimersByTime(120_000));
    expect(result.current.runningId).toBeNull();
    expect(onFinish).not.toHaveBeenCalled();
  });

  it("fige le temps restant en pause, puis repart de ce reste à la reprise", () => {
    const onFinish = vi.fn();
    const { result } = renderHook(() => useRestTimer(onFinish));
    act(() => result.current.start("r1", 60));
    act(() => void vi.advanceTimersByTime(20_000));
    act(() => result.current.pause());
    expect(result.current).toMatchObject({ runningId: "r1", paused: true, remaining: 40 });

    act(() => void vi.advanceTimersByTime(120_000));
    expect(result.current).toMatchObject({ runningId: "r1", paused: true, remaining: 40 });
    expect(onFinish).not.toHaveBeenCalled();

    act(() => result.current.resume());
    expect(result.current.paused).toBe(false);
    act(() => void vi.advanceTimersByTime(10_000));
    expect(result.current.remaining).toBe(30);
    act(() => void vi.advanceTimersByTime(31_000));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it("se réinitialise : stop efface le chrono, y compris en pause", () => {
    const { result } = renderHook(() => useRestTimer());
    act(() => result.current.start("r1", 60));
    act(() => result.current.pause());
    act(() => result.current.stop());
    expect(result.current).toMatchObject({ runningId: null, paused: false, remaining: 0 });
  });

  it("ne garde qu'un chrono : en lancer un second remplace le premier", () => {
    const { result } = renderHook(() => useRestTimer());
    act(() => result.current.start("r1", 60));
    act(() => void vi.advanceTimersByTime(10_000));
    act(() => result.current.start("r2", 120));
    expect(result.current).toMatchObject({ runningId: "r2", remaining: 120 });
  });

  it("reste juste quand les minuteries sont retardées (onglet en arrière-plan)", () => {
    const { result } = renderHook(() => useRestTimer());
    act(() => result.current.start("r1", 60));
    // Un seul « réveil » tardif, 45 s après : le calcul part de l'échéance.
    act(() => {
      vi.setSystemTime(Date.now() + 45_000);
      vi.advanceTimersByTime(250);
    });
    expect(result.current.remaining).toBe(15);
  });
});
