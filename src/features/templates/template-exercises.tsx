"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useId, useState } from "react";
import { collapsedCount, plural, type PreviewExercise } from "./template-preview";

/**
 * Les exercices d'une routine sur sa carte, pour choisir laquelle démarrer sans l'ouvrir
 * (ADR 0044). Au-delà de quelques exercices, la liste se replie sur les premiers ; le bouton la
 * déplie en entier.
 * Une seule liste, toujours présente : c'est la cible de `aria-controls`, et déplier y ajoute les
 * exercices qui manquaient. Le focus reste sur le bouton, qui ne change pas d'élément.
 */
export function TemplateExercises({
  name,
  exercises,
}: {
  /** Nom de la routine, pour distinguer le bouton de celui des autres cartes. */
  name: string;
  exercises: readonly PreviewExercise[];
}) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  if (exercises.length === 0) return null;

  const hidden = exercises.length - collapsedCount(exercises.length);
  const shown = expanded ? exercises : exercises.slice(0, exercises.length - hidden);
  const Chevron = expanded ? ChevronUp : ChevronDown;

  return (
    <div className="flex flex-col">
      <ul id={listId} className="flex flex-col gap-1 text-sm">
        {shown.map((exercise) => (
          <li key={exercise.id} className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 break-words">{exercise.name}</span>
            {/* Sépare le nom du nombre de séries pour les lecteurs d'écran. */}
            <span className="sr-only">, </span>
            <span className="text-muted-foreground shrink-0 tabular-nums">
              {plural(exercise.sets, "série")}
            </span>
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={listId}
          // Le nom commence par le texte visible (WCAG 2.5.3) et nomme la routine : chaque carte a
          // son bouton, que la liste des boutons d'un lecteur d'écran doit distinguer.
          aria-label={
            expanded
              ? `Réduire la liste des exercices de ${name}`
              : `+ ${hidden} autres exercices de ${name}`
          }
          onClick={() => setExpanded(!expanded)}
          className="text-primary inline-flex min-h-11 items-center gap-1 self-start pr-2 text-sm font-semibold"
        >
          {expanded ? "Réduire" : `+ ${hidden} autres`}
          <Chevron size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
