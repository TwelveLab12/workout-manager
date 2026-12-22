"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface Running {
  id: string;
  remaining: number;
  paused: boolean;
}

/** Alerte sonore tenue par le navigateur : elle sonne même quand la page est gelée (écran verrouillé). */
export interface RestAlarm {
  schedule: (seconds: number) => void;
  cancel: () => void;
}

/**
 * Chrono d'une pause à la fois. Le temps restant se calcule depuis une échéance et non par
 * décompte : un onglet en arrière-plan ralentit les minuteries, l'échéance, elle, reste juste.
 * En pause, le temps restant est figé ; à la reprise, l'échéance repart de ce reste.
 *
 * L'alerte sonore (`alarm`) est programmée au départ et à la reprise, annulée à l'arrêt et en pause.
 * À l'échéance elle n'est pas annulée : c'est elle qui sonne. `onFinish` reçoit alors le repos qui
 * vient de finir, avant le rendu qui l'efface.
 */
export function useRestTimer(onFinish?: (id: string) => void, alarm?: RestAlarm) {
  const [running, setRunning] = useState<Running | null>(null);
  // Miroir synchrone de `running` : les actions y lisent l'état courant sans effet de bord dans un updater.
  const current = useRef<Running | null>(null);
  const endAt = useRef(0);
  const finish = useRef(onFinish);
  const alert = useRef(alarm);
  useEffect(() => {
    finish.current = onFinish;
    alert.current = alarm;
  });

  const update = useCallback((next: Running | null) => {
    current.current = next;
    setRunning(next);
  }, []);

  const runningId = running?.id ?? null;
  const paused = running?.paused ?? false;
  useEffect(() => {
    if (runningId === null || paused) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000));
      if (remaining === 0) {
        // Coupé tout de suite : l'effet ne se nettoie qu'après le prochain rendu.
        clearInterval(timer);
        update(null);
        finish.current?.(runningId);
      } else if (current.current && current.current.remaining !== remaining) {
        update({ ...current.current, remaining });
      }
    }, 250);
    return () => clearInterval(timer);
  }, [runningId, paused, update]);

  const start = useCallback(
    (id: string, seconds: number) => {
      endAt.current = Date.now() + seconds * 1000;
      update({ id, remaining: seconds, paused: false });
      alert.current?.schedule(seconds);
    },
    [update],
  );
  /** Lance le chrono seulement si aucun n'est actif (même en pause) ; renvoie `true` s'il a démarré. */
  const startIfIdle = useCallback(
    (id: string, seconds: number) => {
      if (current.current) return false;
      start(id, seconds);
      return true;
    },
    [start],
  );
  const pause = useCallback(() => {
    const previous = current.current;
    if (!previous || previous.paused) return;
    const remaining = Math.max(1, Math.ceil((endAt.current - Date.now()) / 1000));
    update({ ...previous, remaining, paused: true });
    alert.current?.cancel();
  }, [update]);
  const resume = useCallback(() => {
    const previous = current.current;
    if (!previous?.paused) return;
    endAt.current = Date.now() + previous.remaining * 1000;
    update({ ...previous, paused: false });
    alert.current?.schedule(previous.remaining);
  }, [update]);
  /** Arrête et efface le chrono : la pause revient à sa durée pleine, prête à être relancée. */
  const stop = useCallback(() => {
    update(null);
    alert.current?.cancel();
  }, [update]);

  return {
    runningId,
    remaining: running?.remaining ?? 0,
    paused,
    start,
    startIfIdle,
    pause,
    resume,
    stop,
  };
}
