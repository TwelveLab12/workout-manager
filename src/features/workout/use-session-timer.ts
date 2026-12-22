"use client";

import type { Preferences } from "@/domain/preferences";
import type { RestToStart } from "@/domain/set-rest";
import { cancelAlarm, scheduleAlarm } from "@/lib/audio/rest-alarm";
import { formatClock } from "@/lib/format";
import { useRestTimer } from "./use-rest-timer";
import { useWakeLock } from "./use-wake-lock";

/**
 * Le chrono de repos vu par les composants : un seul tourne à la fois, dans toute la séance. Chaque
 * commande est annoncée aux lecteurs d'écran. Un composant ne déclare que la partie qu'il affiche.
 */
export interface RestTimerControls {
  /** Série, ou pause entre exercices, dont le repos est en cours (même en pause). */
  runningId: string | null;
  /** Secondes restantes. */
  remaining: number;
  paused: boolean;
  onStart: (id: string, seconds: number) => void;
  onPause: () => void;
  onResume: () => void;
  /** Remet le repos à sa durée pleine : le chrono s'arrête, comme `onStop`, mais le dit autrement. */
  onReset: () => void;
  onStop: () => void;
}

/** Un repos arrivé à zéro alors que le focus était dans un bandeau : sa ligne doit le reprendre. */
export interface EndedRest {
  id: string;
  /** Rendre le focus sans faire défiler la page. */
  preventScroll: boolean;
}

interface SessionTimerOptions {
  announce: (text: string) => void;
  preferences: Preferences;
  /** Le repos `id` arrive à zéro : ses boutons vont disparaître, mais sont encore dans la page. */
  onFinish: (id: string) => void;
}

/**
 * Le chrono de la séance : repos, sonnerie, annonces, vibration et écran allumé. Il ignore le focus :
 * c'est à celui qui fait disparaître un bouton de déplacer le focus, avant d'appeler le chrono. Quand
 * le repos finit seul, `onFinish` prévient l'écran, qui s'en charge.
 */
export function useSessionTimer({ announce, preferences, onFinish }: SessionTimerOptions) {
  // Le son vient de l'alerte programmée au départ du repos (il sonne écran verrouillé) ; ici, seuls
  // l'annonce et la vibration, pour quand l'application est au premier plan.
  const timer = useRestTimer(
    (id) => {
      announce("Repos terminé");
      navigator.vibrate?.([200, 100, 200]);
      onFinish(id);
    },
    {
      schedule: (seconds) => {
        if (preferences.soundEnabled) scheduleAlarm(seconds, preferences.ringtone);
      },
      cancel: cancelAlarm,
    },
  );
  const { runningId, remaining, paused } = timer;
  useWakeLock(preferences.keepScreenAwake && runningId !== null && !paused);

  const announceStart = (seconds: number) => announce(`Pause de ${formatClock(seconds)} lancée`);

  const controls: RestTimerControls = {
    runningId,
    remaining,
    paused,
    onStart: (id, seconds) => {
      timer.start(id, seconds);
      announceStart(seconds);
    },
    onPause: () => {
      timer.pause();
      announce("Repos en pause");
    },
    onResume: () => {
      timer.resume();
      announce("Repos repris");
    },
    onReset: () => {
      timer.stop();
      announce("Repos réinitialisé");
    },
    onStop: () => {
      timer.stop();
      announce("Repos arrêté");
    },
  };

  /** Lance ou arrête le repos `id`, sans annonce : le bouton de la pause entre exercices. */
  function toggleRest(id: string, seconds: number) {
    if (runningId === id) timer.stop();
    else timer.start(id, seconds);
  }

  /**
   * Une série vient de changer ; `rest` est le repos qui la suit, s'il y en a un. Validée, elle le
   * lance si aucun chrono ne court (annoncé seulement s'il démarre). Dévalidée, elle l'arrête s'il
   * court, sans annonce.
   */
  function afterSetChange(rest: RestToStart | undefined, done: boolean | undefined) {
    if (!rest) return;
    if (done === true) {
      if (timer.startIfIdle(rest.id, rest.seconds)) announceStart(rest.seconds);
    } else if (done === false && runningId === rest.id) {
      timer.stop();
    }
  }

  return { controls, toggleRest, afterSetChange, stop: timer.stop };
}

export type SessionTimer = ReturnType<typeof useSessionTimer>;
