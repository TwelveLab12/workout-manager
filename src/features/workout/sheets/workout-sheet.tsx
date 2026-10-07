"use client";

import { Sheet, SheetContent } from "@/components/ui/sheet";

interface WorkoutSheetProps {
  open: boolean;
  onClose: () => void;
  /** Élément à refocaliser à la fermeture, résolu à ce moment-là : le DOM a pu changer entre-temps. */
  getReturnFocus: () => HTMLElement | null;
  children: React.ReactNode;
}

/**
 * Une seule feuille pour tous les écrans secondaires : changer de contenu (recherche → création
 * d'exercice) ne ferme ni ne rouvre le dialogue, donc le focus revient au bon bouton à la fin.
 */
export function WorkoutSheet({ open, onClose, getReturnFocus, children }: WorkoutSheetProps) {
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        finalFocus={getReturnFocus}
        className="mx-auto max-h-[92dvh] max-w-md gap-3 overflow-y-auto rounded-t-2xl pb-[calc(1rem+env(safe-area-inset-bottom))] data-[side=bottom]:inset-x-0 sm:max-w-md"
      >
        {children}
      </SheetContent>
    </Sheet>
  );
}
