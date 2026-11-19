"use client";

import { useEffect, useState } from "react";
import type { UndoState } from "./use-workout-session";

/** Durée d'affichage de « Annuler » pour un utilisateur du pointeur ou du toucher. */
const DISPLAY_MS = 8000;

const isEditable = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

interface UndoToastProps {
  undo: UndoState | null;
  onUndo: () => void;
  onDismiss: () => void;
}

/**
 * Remplace toute confirmation bloquante : l'action est faite tout de suite et reste annulable.
 * La région `status` est toujours dans la page, pour que le message soit annoncé à son apparition.
 *
 * Délai (WCAG 2.2.1) : le toast s'efface au bout de quelques secondes pour qui utilise le pointeur
 * ou le toucher, et il est suspendu tant que le focus ou le pointeur est sur « Annuler ». Dès que
 * le clavier est utilisé il ne s'efface plus : il reste jusqu'au prochain changement. Ctrl/⌘+Z
 * annule depuis n'importe où, sans avoir à atteindre le bouton.
 */
export function UndoToast({ undo, onUndo, onDismiss }: UndoToastProps) {
  const [paused, setPaused] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const id = undo?.id;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      setKeyboard(true);
      const isUndoKey = (event.ctrlKey || event.metaKey) && !event.shiftKey && event.key === "z";
      if (isUndoKey && undo && !isEditable(event.target)) {
        event.preventDefault();
        onUndo();
      }
    };
    const onPointerDown = () => setKeyboard(false);
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [undo, onUndo]);

  useEffect(() => {
    if (id === undefined || paused || keyboard) return;
    const timer = setTimeout(onDismiss, DISPLAY_MS);
    return () => clearTimeout(timer);
  }, [id, paused, keyboard, onDismiss]);

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md"
    >
      {undo && (
        <div className="pointer-events-auto flex items-center justify-between gap-3 rounded-xl bg-foreground py-1 pr-1.5 pl-4 text-background shadow-lg">
          <span>{undo.message}</span>
          <button
            type="button"
            onClick={onUndo}
            onPointerEnter={() => setPaused(true)}
            onPointerLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
            aria-keyshortcuts="Control+Z Meta+Z"
            className="h-11 rounded-lg bg-card px-3.5 font-bold text-primary"
          >
            Annuler
          </button>
        </div>
      )}
    </div>
  );
}
