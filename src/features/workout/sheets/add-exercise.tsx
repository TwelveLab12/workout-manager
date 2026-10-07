"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SheetClose, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { ExerciseRef } from "@/domain/workout";
import { searchCatalog } from "../exercise-catalog";

interface AddExerciseProps {
  /** `null` tant que les exercices déjà saisis se chargent. */
  catalog: ExerciseRef[] | null;
  onPick: (exercise: ExerciseRef) => void;
  /** Le nom tapé n'existe pas : ouvre le formulaire de création. */
  onCreate: (name: string) => void;
}

/** Recherche parmi les exercices déjà saisis ; sinon création d'un nouvel exercice. */
export function AddExercise({ catalog, onPick, onCreate }: AddExerciseProps) {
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
    if (target) onPick(target);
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
          className="border-input h-12 text-base md:text-base"
        />
      </div>
      <p role="status" className="text-muted-foreground px-4 text-sm">
        {status()}
      </p>
      <ul className="flex flex-col gap-2 px-4">
        {matches.map((entry) => (
          <li key={entry.name}>
            <button
              type="button"
              onClick={() => onPick(entry)}
              className="bg-secondary hover:bg-border flex min-h-13 w-full items-center justify-between gap-2 rounded-xl px-4 py-2 text-left font-semibold"
            >
              <span className="flex min-w-0 flex-col">
                <span>{entry.name}</span>
                {entry.description && (
                  <span className="text-muted-foreground text-sm font-medium">
                    {entry.description}
                  </span>
                )}
              </span>
              {entry.equipment && (
                <span className="bg-accent text-accent-foreground shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold tracking-wider uppercase">
                  {entry.equipment}
                </span>
              )}
            </button>
          </li>
        ))}
        {canCreate && (
          <li>
            <button
              type="button"
              onClick={() => onCreate(typed)}
              className="border-primary bg-accent text-accent-foreground flex min-h-13 w-full items-center rounded-xl border px-4 text-left font-semibold"
            >
              + Créer « {typed} »
            </button>
          </li>
        )}
      </ul>
      <SheetFooter>
        <SheetClose render={<Button type="button" variant="outline" className="h-12 text-base" />}>
          Fermer
        </SheetClose>
      </SheetFooter>
    </form>
  );
}
