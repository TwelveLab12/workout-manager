"use client";

import { useCallback, useEffect, useState } from "react";
import { DEFAULT_PREFERENCES, type Preferences } from "@/domain/preferences";
import { loadPreferences, savePreferences } from "@/lib/preferences/preferences-store";
import { getWorkoutDatabase } from "@/lib/repositories/get-workout-repository";

/**
 * Les réglages de l'appareil. Les défauts servent le temps de la lecture, et si elle échoue : un
 * stockage illisible ne doit jamais empêcher de s'entraîner.
 */
export function usePreferences() {
  const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadPreferences(getWorkoutDatabase()).then(
      (value) => {
        if (cancelled) return;
        setPreferences(value);
        setLoaded(true);
      },
      () => {
        if (!cancelled) setLoaded(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const update = useCallback((patch: Partial<Preferences>) => {
    setPreferences((previous) => {
      const next = { ...previous, ...patch };
      savePreferences(getWorkoutDatabase(), next).catch(() => {});
      return next;
    });
  }, []);

  return { preferences, loaded, update };
}
