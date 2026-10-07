"use client";

import { useEffect, useState } from "react";
import type { UndoState } from "./use-workout-session";

/** Durée d'affichage de « Annuler », volontairement longue : c'est le seul filet de sécurité. */
const DISPLAY_MS = 8000;

interface UndoToastProps {
  undo: UndoState | null;
  onUndo: () => void;
  onDismiss: () => void;
}

/**
 * Remplace toute confirmation bloquante : l'action est faite tout de suite et reste annulable.
 * La région `status` est toujours dans la page, pour que le message soit annoncé à son apparition.
 * Le délai est suspendu tant que le focus ou le pointeur est sur « Annuler » (WCAG 2.2.1).
 */
export function UndoToast({ undo, onUndo, onDismiss }: UndoToastProps) {
  const [paused, setPaused] = useState(false);
  const id = undo?.id;

  useEffect(() => {
    if (id === undefined || paused) return;
    const timer = setTimeout(onDismiss, DISPLAY_MS);
    return () => clearTimeout(timer);
  }, [id, paused, onDismiss]);

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md"
    >
      {undo && (
        <div className="bg-foreground text-background pointer-events-auto flex items-center justify-between gap-3 rounded-xl py-1 pr-1.5 pl-4 shadow-lg">
          <span>{undo.message}</span>
          <button
            type="button"
            onClick={onUndo}
            onPointerEnter={() => setPaused(true)}
            onPointerLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
            className="bg-card text-primary h-11 rounded-lg px-3.5 font-bold"
          >
            Annuler
          </button>
        </div>
      )}
    </div>
  );
}
