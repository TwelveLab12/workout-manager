import Link from "next/link";
import { NAV_ITEMS } from "@/features/navigation/nav-items";

/** Ce qu'affiche une séance, ou une routine (`template`), sans aucun exercice. */
export function EmptySession({ template }: { template: boolean }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border p-6 text-center text-muted-foreground">
      <p className="font-heading text-xl font-bold text-foreground">Aucun exercice</p>
      <p>
        Ajoute ton premier exercice avec « + Exercice » pour commencer
        {template ? " la routine" : " la séance"}.
      </p>
      {!template && (
        <Link href={NAV_ITEMS.templates.href} className="font-semibold text-primary underline">
          Partir d&apos;une routine
        </Link>
      )}
    </div>
  );
}
