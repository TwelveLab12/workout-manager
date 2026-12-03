"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { byFocusKey, focusWhenReady } from "@/lib/focus";

interface ReorderModeOptions {
  announce: (text: string) => void;
  /** Séance terminée : elle n'est plus déplaçable, le mode est coupé. */
  ended: boolean;
}

/** Mode « Réorganiser » : cartes compactes, déplacement au glissement ou par Monter / Descendre. */
export function useReorderMode({ announce, ended }: ReorderModeOptions) {
  const [requested, setRequested] = useState(false);
  const active = requested && !ended;

  // Le mode s'ouvre depuis le menu et se ferme par la barre du bas, qui disparaît avec lui : le focus
  // va à « Terminer la réorganisation » à l'entrée, au menu à la sortie.
  function enter() {
    setRequested(true);
    announce("Réorganisation : mode activé");
    focusWhenReady(byFocusKey("reorder-done"));
  }

  function leave() {
    setRequested(false);
    announce("Réorganisation terminée");
    focusWhenReady(byFocusKey("app-menu"));
  }

  const onEscape = useEffectEvent(leave);
  // Échap quitte le mode, sauf pendant un glissement au clavier (où il l'annule) ou sous un dialogue.
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [data-focus^="move:"][aria-pressed="true"]')) {
        return;
      }
      onEscape();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [active]);

  return { active, enter, leave };
}
