"use client";

import { useEffect } from "react";

/**
 * Garde l'écran allumé tant que `active`. Le navigateur libère le verrou quand la page est masquée :
 * on le redemande au retour. Sans l'API (ou si elle refuse), l'écran se comporte comme d'habitude.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const request = () => {
      navigator.wakeLock.request("screen").then(
        (lock) => {
          if (cancelled) void lock.release().catch(() => {});
          else sentinel = lock;
        },
        () => {},
      );
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") request();
    };

    request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel?.release().catch(() => {});
    };
  }, [active]);
}
