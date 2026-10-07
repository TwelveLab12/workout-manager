"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface Running {
  id: string;
  remaining: number;
}

/**
 * Chrono d'une pause à la fois. Le temps restant se calcule depuis une échéance et non par
 * décompte : un onglet en arrière-plan ralentit les minuteries, l'échéance, elle, reste juste.
 */
export function useRestTimer(onFinish?: () => void) {
  const [running, setRunning] = useState<Running | null>(null);
  const endAt = useRef(0);
  const finish = useRef(onFinish);
  useEffect(() => {
    finish.current = onFinish;
  });

  const runningId = running?.id ?? null;
  useEffect(() => {
    if (runningId === null) return;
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
  }, [runningId]);

  const start = useCallback((id: string, seconds: number) => {
    endAt.current = Date.now() + seconds * 1000;
    setRunning({ id, remaining: seconds });
  }, []);
  const stop = useCallback(() => setRunning(null), []);

  return { runningId, remaining: running?.remaining ?? 0, start, stop };
}
