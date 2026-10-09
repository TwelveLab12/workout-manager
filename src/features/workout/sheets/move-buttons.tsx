import { useState } from "react";
import { Button } from "@/components/ui/button";

interface MoveButtonsProps {
  /** « l'exercice », « la série » : complète le nom accessible des boutons. */
  what: string;
  /** Position actuelle à partir de 0, et nombre d'éléments. */
  index: number;
  count: number;
  onMove: (direction: -1 | 1) => void;
}

/**
 * Alternative au glissement (WCAG 2.5.7) : déplacer d'un cran au clic, sans geste. Les boutons
 * restent focalisables en bout de liste (`aria-disabled`, pas `disabled`) pour ne pas perdre le
 * focus quand l'élément atteint la première ou la dernière place.
 */
export function MoveButtons({ what, index, count, onMove }: MoveButtonsProps) {
  // La feuille ouverte rend le reste de l'écran inerte : l'annonce de la nouvelle position vit ici.
  const [announcement, setAnnouncement] = useState("");
  if (count < 2) return null;
  const button = (direction: -1 | 1, label: string) => {
    const blocked = direction === -1 ? index === 0 : index === count - 1;
    return (
      <Button
        type="button"
        variant="outline"
        aria-label={`${label} ${what}`}
        aria-disabled={blocked}
        onClick={() => {
          if (blocked) return;
          onMove(direction);
          setAnnouncement(`Position ${index + direction + 1} sur ${count}, enregistrée`);
        }}
        className="h-12 flex-1 text-base aria-disabled:opacity-50"
      >
        <span aria-hidden="true">{direction === -1 ? "↑ " : "↓ "}</span>
        <span aria-hidden="true">{label}</span>
      </Button>
    );
  };
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">
        Position : {index + 1} sur {count}
        <span className="text-muted-foreground block font-normal">
          Le déplacement est enregistré tout de suite.
        </span>
      </legend>
      <div className="flex gap-2">
        {button(-1, "Monter")}
        {button(1, "Descendre")}
      </div>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </fieldset>
  );
}
