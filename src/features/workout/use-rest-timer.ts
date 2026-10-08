"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface Running {
  id: string;
  remaining: number;
  paused: boolean;
}

/**
 * Chrono d'une pause à la fois. Le temps restant se calcule depuis une échéance et non par
 * décompte : un onglet en arrière-plan ralentit les minuteries, l'échéance, elle, reste juste.
 * En pause, le temps restant est figé ; à la reprise, l'échéance repart de ce reste.
 */
export function useRestTimer(onFinish?: () => void) {
  const [running, setRunning] = useState<Running | null>(null);
  const endAt = useRef(0);
  const finish = useRef(onFinish);
  useEffect(() => {
    finish.current = onFinish;
  });

  const runningId = running?.id ?? null;
  const paused = running?.paused ?? false;
  useEffect(() => {
    if (runningId === null || paused) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000));
      if (remaining === 0) {
        // Coupé tout de suite : l'effet ne se nettoie qu'après le prochain rendu.
        clearInterval(timer);
        setRunning(null);
        finish.current?.();
      } else {
        setRunning((previous) =>
          previous && previous.remaining !== remaining ? { ...previous, remaining } : previous,
        );
      }
    }, 250);
    return () => clearInterval(timer);
  }, [runningId, paused]);

  const start = useCallback((id: string, seconds: number) => {
    endAt.current = Date.now() + seconds * 1000;
    setRunning({ id, remaining: seconds, paused: false });
  }, []);
  const pause = useCallback(() => {
    setRunning((previous) => {
      if (!previous || previous.paused) return previous;
      const remaining = Math.max(1, Math.ceil((endAt.current - Date.now()) / 1000));
      return { ...previous, remaining, paused: true };
    });
  }, []);
  const resume = useCallback(() => {
    setRunning((previous) => {
      if (!previous?.paused) return previous;
      endAt.current = Date.now() + previous.remaining * 1000;
      return { ...previous, paused: false };
    });
  }, []);
  /** Arrête et efface le chrono : la pause revient à sa durée pleine, prête à être relancée. */
  const stop = useCallback(() => setRunning(null), []);

  return { runningId, remaining: running?.remaining ?? 0, paused, start, pause, resume, stop };
}
