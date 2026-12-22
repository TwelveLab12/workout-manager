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
    expect(onFinish).toHaveBeenCalledExactlyOnceWith("r1");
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

  it("startIfIdle ne touche pas un chrono actif, qu'il tourne ou soit en pause", () => {
    const { result } = renderHook(() => useRestTimer());
    act(() => void result.current.startIfIdle("r1", 60));
    act(() => void vi.advanceTimersByTime(10_000));

    let started = true;
    act(() => void (started = result.current.startIfIdle("r2", 120)));
    expect(started).toBe(false);
    expect(result.current).toMatchObject({ runningId: "r1", remaining: 50 });

    act(() => result.current.pause());
    act(() => void (started = result.current.startIfIdle("r2", 120)));
    expect(started).toBe(false);
    expect(result.current).toMatchObject({ runningId: "r1", remaining: 50, paused: true });
  });

  it("startIfIdle démarre quand aucun chrono n'est actif", () => {
    const { result } = renderHook(() => useRestTimer());
    let started = false;
    act(() => void (started = result.current.startIfIdle("r1", 60)));
    expect(started).toBe(true);
    expect(result.current).toMatchObject({ runningId: "r1", remaining: 60 });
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

  describe("alerte sonore", () => {
    const makeAlarm = () => ({ schedule: vi.fn(), cancel: vi.fn() });

    it("se programme au départ avec la durée du repos", () => {
      const alarm = makeAlarm();
      const { result } = renderHook(() => useRestTimer(undefined, alarm));
      act(() => result.current.start("r1", 90));
      expect(alarm.schedule).toHaveBeenCalledExactlyOnceWith(90);
    });

    it("s'annule en pause et se reprogramme avec le temps restant à la reprise", () => {
      const alarm = makeAlarm();
      const { result } = renderHook(() => useRestTimer(undefined, alarm));
      act(() => result.current.start("r1", 60));
      act(() => void vi.advanceTimersByTime(20_000));
      act(() => result.current.pause());
      expect(alarm.cancel).toHaveBeenCalledTimes(1);

      act(() => result.current.resume());
      expect(alarm.schedule).toHaveBeenLastCalledWith(40);
    });

    it("s'annule à l'arrêt", () => {
      const alarm = makeAlarm();
      const { result } = renderHook(() => useRestTimer(undefined, alarm));
      act(() => result.current.start("r1", 60));
      act(() => result.current.stop());
      expect(alarm.cancel).toHaveBeenCalledTimes(1);
    });

    it("n'est pas annulée à l'échéance : c'est elle qui sonne", () => {
      const alarm = makeAlarm();
      const { result } = renderHook(() => useRestTimer(undefined, alarm));
      act(() => result.current.start("r1", 5));
      act(() => void vi.advanceTimersByTime(6_000));
      expect(result.current.runningId).toBeNull();
      expect(alarm.cancel).not.toHaveBeenCalled();
    });

    it("ne se programme pas à la reprise d'un chrono qui ne tourne pas en pause", () => {
      const alarm = makeAlarm();
      const { result } = renderHook(() => useRestTimer(undefined, alarm));
      act(() => result.current.start("r1", 60));
      act(() => result.current.resume());
      expect(alarm.schedule).toHaveBeenCalledTimes(1);
    });
  });
});
