import { cn } from "cn";
import { SheetFooter } from "@/components/ui/sheet";

/**
 * Pied de feuille toujours visible (sauf écran très bas) : le corps de la feuille défile, « Annuler » et « Enregistrer »
 * restent en bas, à portée du pouce, même quand le formulaire dépasse l'écran ou que le clavier
 * virtuel en cache une partie. Le composant `SheetFooter` généré reste tel quel.
 */
export function StickyFooter({ className, ...props }: React.ComponentProps<typeof SheetFooter>) {
  return (
    <SheetFooter
      className={cn(
        "sticky bottom-0 z-10 border-t border-border bg-popover pb-[calc(1rem+env(safe-area-inset-bottom))]",
        // Écran très bas (paysage, zoom 400 %, clavier ouvert) : le pied reprendrait la moitié de la vue,
        // il redevient un simple pied de formulaire (WCAG 1.4.10).
        "[@media(max-height:480px)]:static",
        className,
      )}
      {...props}
    />
  );
}
