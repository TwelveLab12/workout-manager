"use client";

import { useEffect, useRef } from "react";
import { focusWhenReady } from "@/lib/focus";

export interface PageSection {
  /** `id` du titre de la section, focalisable par script (`tabIndex={-1}`). */
  id: string;
  /** Le texte du lien : le titre de la section, ou un nom court qui la résume. */
  label: string;
}

/**
 * Le sommaire d'une page à plusieurs sections, en tête du contenu : un lien d'ancre par section
 * (ADR 0042). Le lien mène au titre de la section **et lui donne le focus**, sinon il resterait sur
 * le lien, en haut de la page ; y compris quand l'ancre est déjà dans l'adresse. Arrivé par une
 * adresse à ancre (`/reglages#sauvegarde-titre`), le focus va aussi au titre.
 */
export function SectionNav({ sections }: { sections: readonly PageSection[] }) {
  const nav = useRef<HTMLElement>(null);

  // Lu dans le DOM, pas dans `sections` : l'effet ne tourne qu'au montage, et un nouveau rendu de la
  // page (saisie, changement d'état du compte) ne ramène jamais le focus sur une section.
  useEffect(() => {
    const focusFromHash = () => {
      const hash = window.location.hash;
      const listed = Array.from(nav.current?.querySelectorAll("a") ?? []).some(
        (link) => link.getAttribute("href") === hash,
      );
      if (listed) focusWhenReady(() => document.getElementById(hash.slice(1)));
    };
    focusFromHash();
    window.addEventListener("hashchange", focusFromHash);
    return () => window.removeEventListener("hashchange", focusFromHash);
  }, []);

  return (
    <nav ref={nav} aria-label="Sections de la page" className="mb-6">
      <ul className="flex flex-wrap gap-2">
        {sections.map(({ id, label }) => (
          <li key={label}>
            <a
              href={`#${id}`}
              onClick={() => focusWhenReady(() => document.getElementById(id))}
              // Bordure `input` (3:1 mesuré sur le fond) : sans soulignement, elle signale le lien.
              className="border-input bg-card hover:bg-secondary inline-flex min-h-11 items-center rounded-xl border px-4 text-sm font-semibold"
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
