"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const REPLAY_DELAY_MS = 60;

/**
 * Message pour une région `role="status"`. Un lecteur d'écran n'annonce qu'un *changement* de
 * texte : annoncer deux fois de suite la même phrase (deux fins de pause) demande donc de vider la
 * région avant de la remplir à nouveau.
 */
export function useAnnouncer() {
  const [message, setMessage] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const announce = useCallback((text: string) => {
    clearTimeout(timer.current);
    setMessage("");
    timer.current = setTimeout(() => setMessage(text), REPLAY_DELAY_MS);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return { message, announce };
}
