import { cn } from "cn";
import { SheetFooter } from "@/components/ui/sheet";

/**
 * Pied de feuille toujours visible : le corps de la feuille défile, « Annuler » et « Enregistrer »
 * restent en bas, à portée du pouce, même quand le formulaire dépasse l'écran ou que le clavier
 * virtuel en cache une partie. Le composant `SheetFooter` généré reste tel quel.
 */
export function StickyFooter({ className, ...props }: React.ComponentProps<typeof SheetFooter>) {
  return (
    <SheetFooter
      className={cn(
        "bg-popover border-border sticky bottom-0 z-10 border-t pb-[calc(1rem+env(safe-area-inset-bottom))]",
        className,
      )}
      {...props}
    />
  );
}
