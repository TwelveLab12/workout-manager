"use client";

import { useRef } from "react";
import { byFocusKey, findFocusTarget } from "@/lib/focus";

/**
 * Où va le focus quand l'élément qui l'avait quitte la page : une feuille se ferme, un exercice est
 * supprimé, une suppression est annulée (WCAG 2.4.3). Les cibles sont des repères `data-focus`, du
 * plus au moins précis.
 */
export function useSessionFocus({ sheetOpen }: { sheetOpen: boolean }) {
  /** Ce qui avait le focus quand la feuille s'est ouverte. */
  const opener = useRef<HTMLElement | null>(null);
  /** Repères qu'attend la fermeture de la feuille, après une suppression faite depuis elle. */
  const pending = useRef<string[] | null>(null);
  /** Repères de ce qui a été supprimé en dernier, à retrouver si on annule. */
  const removed = useRef<string[]>([]);

  /** À appeler avant d'ouvrir une feuille ; d'une feuille à l'autre, le premier bouton reste retenu. */
  function rememberOpener() {
    if (sheetOpen) return;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }

  /** Le menu se ferme en rendant le focus à son bouton : la feuille ouverte depuis lui le reprend aussi. */
  function rememberMenu() {
    opener.current = byFocusKey("app-menu")();
  }

  /**
   * Après une suppression, l'élément qui avait le focus quitte la page : on le pose sur le voisin.
   * Si une feuille est ouverte, c'est elle qui le fait en se refermant (voir `getReturnFocus`).
   * `preventScroll` : sans faire défiler la page, quand rien n'a été demandé à cet instant.
   */
  function moveFocusTo(requested: string[], { preventScroll = false } = {}) {
    // « + Exercice » est toujours là : dernier recours quand plus aucun voisin n'existe.
    const keys = [...requested, "add-exercise"];
    pending.current = keys;
    if (sheetOpen) return;
    requestAnimationFrame(() => {
      pending.current = null;
      findFocusTarget(keys)?.focus({ preventScroll });
    });
  }

  /** Une suppression : le focus va à `focusKeys`, et ira à `focusKeysIfUndone` si elle est annulée. */
  function moveFocusAfterRemoval({
    focusKeys,
    focusKeysIfUndone,
  }: {
    focusKeys: string[];
    focusKeysIfUndone: string[];
  }) {
    removed.current = focusKeysIfUndone;
    moveFocusTo(focusKeys);
  }

  /** Une annulation : le focus va à ce qui avait été supprimé. */
  function moveFocusAfterUndo() {
    moveFocusTo(removed.current);
  }

  /** L'élément qui reçoit le focus quand la feuille se ferme. */
  function getReturnFocus(): HTMLElement | null {
    const keys = pending.current;
    pending.current = null;
    return (keys && findFocusTarget(keys)) || opener.current;
  }

  return {
    rememberOpener,
    rememberMenu,
    moveFocusTo,
    moveFocusAfterRemoval,
    moveFocusAfterUndo,
    getReturnFocus,
  };
}

export type SessionFocus = ReturnType<typeof useSessionFocus>;
