"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SheetClose, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StickyFooter } from "./sticky-footer";
import type { ExerciseVariant } from "@/domain/exercise-library";
import type { ExerciseRef } from "@/domain/workout";
import {
  searchCatalog,
  splitEntry,
  type CatalogEntry,
  type PickOptions,
} from "../exercise-catalog";

interface AddExerciseProps {
  /** `null` tant que les exercices déjà saisis se chargent. */
  catalog: CatalogEntry[] | null;
  /** `options` : ce que l'historique et la bibliothèque savent de l'exercice (éléments, réglages). */
  onPick: (exercise: ExerciseRef, options: PickOptions) => void;
  /** Le nom tapé n'existe pas : ouvre le formulaire de création. */
  onCreate: (name: string) => void;
  /** Ajoute l'exercice du catalogue après avoir réglé ses réglages (variante). */
  onCustomize: (exercise: ExerciseRef, options: PickOptions) => void;
  /** Ajoute la variante comme série de l'exercice (qu'il soit déjà dans la séance ou non) : la feuille reste ouverte. */
  onPickVariant: (entry: CatalogEntry, variant: ExerciseVariant) => void;
}

const pick = (entry: CatalogEntry) => {
  const { exercise, options } = splitEntry(entry);
  return [exercise, options] as const;
};

/** Recherche parmi les exercices déjà saisis ; sinon création d'un nouvel exercice. */
export function AddExercise({
  catalog,
  onPick,
  onCreate,
  onCustomize,
  onPickVariant,
}: AddExerciseProps) {
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const typed = query.trim();
  const { matches, exact } = searchCatalog(catalog ?? [], query);
  const canCreate = typed !== "" && !exact;

  function status(): string {
    if (catalog === null) return "Chargement des exercices…";
    if (!typed) return matches.length > 0 ? "Récents" : "Aucun exercice enregistré pour le moment.";
    if (matches.length === 0) return "Aucun exercice trouvé";
    return `${matches.length} exercice${matches.length > 1 ? "s" : ""} trouvé${matches.length > 1 ? "s" : ""}`;
  }

  // Entrée : prend la correspondance exacte ou unique, sinon propose de créer.
  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!typed) return;
    const target = exact ?? (matches.length === 1 ? matches[0] : undefined);
    if (target) onPick(...pick(target));
    else onCreate(typed);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <SheetHeader>
        <SheetTitle className="font-heading text-xl font-bold tracking-wide uppercase">
          Ajouter un exercice
        </SheetTitle>
      </SheetHeader>
      <div className="flex flex-col gap-1.5 px-4">
        <Label htmlFor="exercise-search">Nom de l&apos;exercice</Label>
        <Input
          id="exercise-search"
          ref={input}
          type="search"
          value={query}
          placeholder="Ex. Squat"
          autoComplete="off"
          enterKeyHint="go"
          onChange={(event) => setQuery(event.target.value)}
          className="h-12 border-input text-base md:text-base"
        />
      </div>
      <p role="status" className="px-4 text-sm text-muted-foreground">
        {status()}
      </p>
      <ul className="flex flex-col gap-2 px-4">
        {matches.map((entry) => (
          <li key={entry.name} className="flex flex-col gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onPick(...pick(entry))}
                className="flex min-h-13 min-w-0 flex-1 items-center justify-between gap-2 rounded-xl bg-secondary px-4 py-2 text-left font-semibold hover:bg-border"
              >
                <span className="flex min-w-0 flex-col">
                  <span>{entry.name}</span>
                  {entry.description && (
                    <span className="text-sm font-medium text-muted-foreground">
                      {entry.description}
                    </span>
                  )}
                </span>
                {entry.equipment && (
                  <span className="shrink-0 rounded-md bg-accent px-2 py-0.5 text-xs font-semibold tracking-wider text-accent-foreground uppercase">
                    {entry.equipment}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onCustomize(...pick(entry))}
                aria-label={`Ajouter ${entry.name} avec d'autres réglages`}
                className="flex min-h-13 w-16 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border border-input text-xs font-semibold hover:bg-secondary"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
                  <circle cx="16" cy="7" r="2" />
                  <circle cx="8" cy="17" r="2" />
                </svg>
                <span aria-hidden="true">Réglages</span>
              </button>
            </div>
            {entry.library && entry.library.variants.length > 0 && (
              <div
                role="group"
                aria-label={`Variantes de ${entry.name}`}
                className="flex flex-wrap gap-2"
              >
                {entry.library.variants.map((variant) => (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => onPickVariant(entry, variant)}
                    aria-label={`Ajouter la variante ${variant.name} de ${entry.name}`}
                    className="inline-flex min-h-11 items-center rounded-xl border border-primary bg-accent px-3 text-sm font-semibold text-accent-foreground"
                  >
                    <span aria-hidden="true">+ {variant.name}</span>
                  </button>
                ))}
              </div>
            )}
          </li>
        ))}
        {canCreate && (
          <li>
            <button
              type="button"
              onClick={() => onCreate(typed)}
              className="flex min-h-13 w-full items-center rounded-xl border border-primary bg-accent px-4 text-left font-semibold text-accent-foreground"
            >
              + Créer « {typed} »
            </button>
          </li>
        )}
      </ul>
      <StickyFooter>
        <SheetClose render={<Button type="button" variant="outline" className="h-12 text-base" />}>
          Fermer
        </SheetClose>
      </StickyFooter>
    </form>
  );
}
