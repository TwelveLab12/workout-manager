"use client";

import { ArrowDown, ArrowUp, ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "cn";
import type { ExerciseItem, WorkoutItem, WorkoutSet } from "@/domain/workout";
import { formatClock, formatNumber } from "@/lib/format";
import { INERT_LOOK } from "./inert-look";
import { GripIcon, SortableItem, SortableList } from "./sortable";

interface ReorderListProps {
  items: readonly WorkoutItem[];
  /** Déplace un exercice à `toIndex` parmi les exercices (les pauses gardent leur place). */
  onMoveExercise: (exerciseId: string, toIndex: number) => void;
  onMoveSet: (exerciseId: string, setId: string, toIndex: number) => void;
  /** Annonce lue par les lecteurs d'écran (région d'état de l'écran). */
  announce: (message: string) => void;
}

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? "s" : ""}`;

/** « 12 × 48 kg », avec le libellé de la variante quand la série en a un. */
const setSummary = (set: WorkoutSet) =>
  `${set.reps} × ${formatNumber(set.weight)} ${set.unit}${set.label ? ` · ${set.label}` : ""}`;

/** Remet le focus sur le bouton qui vient d'agir : la liste réordonnée a pu le déplacer dans le DOM. */
function refocus(key: string) {
  requestAnimationFrame(() =>
    document.querySelector<HTMLElement>(`[data-focus="${key}"]`)?.focus(),
  );
}

/**
 * Le mode « Réorganiser » : des cartes compactes (nom, nombre de séries) où chaque exercice, et
 * chaque série une fois dépliée, se déplace de deux façons : en glissant la poignée, ou avec
 * Monter / Descendre (WCAG 2.5.7 : un simple appui suffit, sans geste). Ni validation ni
 * modification ici ; le focus reste sur le bouton qui vient d'agir et la nouvelle position est
 * annoncée.
 */
export function ReorderList({ items, onMoveExercise, onMoveSet, announce }: ReorderListProps) {
  const exercises = items.filter((item): item is ExerciseItem => item.type === "exercise");
  const ids = exercises.map((exercise) => exercise.id);
  const nameOf = (id: string) => exercises.find((e) => e.id === id)?.exercise.name ?? "Exercice";

  function moveExerciseBy(id: string, direction: -1 | 1) {
    const from = ids.indexOf(id);
    const to = from + direction;
    if (to < 0 || to >= ids.length) {
      announce(`${nameOf(id)} est déjà en ${direction === -1 ? "première" : "dernière"} position`);
      return;
    }
    onMoveExercise(id, to);
    announce(`${nameOf(id)} : position ${to + 1} sur ${ids.length}`);
    refocus(`reorder-${direction === -1 ? "up" : "down"}:${id}`);
  }

  return (
    <SortableList
      ids={ids}
      labelOf={nameOf}
      onMove={onMoveExercise}
      renderOverlay={(id) => {
        const exercise = exercises.find((e) => e.id === id);
        return (
          <div
            aria-hidden="true"
            className="flex items-center gap-3 rounded-2xl border-2 border-primary bg-card p-3 shadow-lg"
          >
            <GripIcon />
            <div className="min-w-0">
              <p className="font-heading text-xl leading-tight font-bold break-words">
                {exercise?.exercise.name}
              </p>
              <p className="text-sm text-muted-foreground">
                {plural(exercise?.sets.length ?? 0, "série")}
              </p>
            </div>
          </div>
        );
      }}
    >
      <ul className="flex flex-col gap-3">
        {items.map((item) =>
          item.type === "exercise" ? (
            <SortableItem
              as="li"
              key={item.id}
              id={item.id}
              handleLabel={`Déplacer l'exercice ${item.exercise.name}`}
            >
              {(grip) => (
                <ReorderCard
                  exercise={item}
                  grip={grip}
                  index={ids.indexOf(item.id)}
                  count={ids.length}
                  onMoveBy={(direction) => moveExerciseBy(item.id, direction)}
                  onMoveSet={(setId, toIndex) => onMoveSet(item.id, setId, toIndex)}
                  announce={announce}
                />
              )}
            </SortableItem>
          ) : (
            // Une pause garde sa place entre deux exercices : elle se lit, elle ne se déplace pas.
            <li key={item.id} className="text-center text-sm text-muted-foreground">
              Repos entre exercices :{" "}
              <b className="tabular-nums">{formatClock(item.durationSec)}</b>
            </li>
          ),
        )}
      </ul>
    </SortableList>
  );
}

function MoveButton({
  direction,
  label,
  blocked,
  focusKey,
  onClick,
  onBlocked,
}: {
  direction: -1 | 1;
  label: string;
  blocked: boolean;
  focusKey: string;
  onClick: () => void;
  /** Appui en bout de liste : dit pourquoi rien ne bouge, au lieu de ne rien faire en silence. */
  onBlocked: () => void;
}) {
  const Icon = direction === -1 ? ArrowUp : ArrowDown;
  return (
    // `aria-disabled` plutôt que `disabled` : arrivé en bout de liste, le bouton garde le focus.
    <button
      type="button"
      aria-label={label}
      aria-disabled={blocked}
      data-focus={focusKey}
      onClick={() => (blocked ? onBlocked() : onClick())}
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-[10px] border border-border bg-card aria-disabled:border-border/50",
        INERT_LOOK,
      )}
    >
      <Icon size={20} aria-hidden="true" />
    </button>
  );
}

interface ReorderCardProps {
  exercise: ExerciseItem;
  grip: React.ReactNode;
  index: number;
  count: number;
  onMoveBy: (direction: -1 | 1) => void;
  onMoveSet: (setId: string, toIndex: number) => void;
  announce: (message: string) => void;
}

function ReorderCard({
  exercise,
  grip,
  index,
  count,
  onMoveBy,
  onMoveSet,
  announce,
}: ReorderCardProps) {
  const { name } = exercise.exercise;
  const { sets } = exercise;
  const [expanded, setExpanded] = useState(false);
  const panel = useId();

  return (
    <article className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-3">
      <div className="min-w-0">
        <h2 className="font-heading text-xl leading-tight font-bold break-words">{name}</h2>
        <p className="text-sm text-muted-foreground">
          {plural(sets.length, "série")}
          {exercise.exercise.equipment ? ` · ${exercise.exercise.equipment}` : ""}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {grip}
        <MoveButton
          direction={-1}
          label={`Monter l'exercice ${name}`}
          blocked={index === 0}
          focusKey={`reorder-up:${exercise.id}`}
          onClick={() => onMoveBy(-1)}
          onBlocked={() => onMoveBy(-1)}
        />
        <MoveButton
          direction={1}
          label={`Descendre l'exercice ${name}`}
          blocked={index === count - 1}
          focusKey={`reorder-down:${exercise.id}`}
          onClick={() => onMoveBy(1)}
          onBlocked={() => onMoveBy(1)}
        />
        {sets.length > 1 && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={panel}
            onClick={() => setExpanded((value) => !value)}
            className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border border-border bg-card px-3 font-semibold hover:bg-secondary"
          >
            <span>Séries</span> <span className="sr-only">de {name}</span>
            <ChevronDown
              size={18}
              aria-hidden="true"
              className={
                expanded
                  ? "rotate-180 motion-safe:transition-transform"
                  : "motion-safe:transition-transform"
              }
            />
          </button>
        )}
      </div>
      {sets.length > 1 && (
        // Toujours dans le DOM, masqué quand il est replié : la cible de `aria-controls` existe.
        <div id={panel} hidden={!expanded}>
          <SetReorder exerciseName={name} sets={sets} onMoveSet={onMoveSet} announce={announce} />
        </div>
      )}
    </article>
  );
}

function SetReorder({
  exerciseName,
  sets,
  onMoveSet,
  announce,
}: {
  exerciseName: string;
  sets: readonly WorkoutSet[];
  onMoveSet: (setId: string, toIndex: number) => void;
  announce: (message: string) => void;
}) {
  const ids = sets.map((set) => set.id);
  const label = (id: string) => `Série ${ids.indexOf(id) + 1} de ${exerciseName}`;

  function moveBy(id: string, direction: -1 | 1) {
    const from = ids.indexOf(id);
    const to = from + direction;
    if (to < 0 || to >= ids.length) {
      announce(`${label(id)} est déjà en ${direction === -1 ? "première" : "dernière"} position`);
      return;
    }
    onMoveSet(id, to);
    announce(`Série ${to + 1} de ${exerciseName} : position ${to + 1} sur ${ids.length}`);
    refocus(`reorder-set-${direction === -1 ? "up" : "down"}:${id}`);
  }

  return (
    <SortableList
      ids={ids}
      labelOf={label}
      onMove={onMoveSet}
      renderOverlay={(id) => {
        const set = sets.find((s) => s.id === id);
        return (
          <div
            aria-hidden="true"
            className="flex items-center gap-3 rounded-xl border-2 border-primary bg-card p-2 shadow-lg"
          >
            <GripIcon />
            <p className="font-semibold tabular-nums">
              Série {ids.indexOf(id) + 1} · {set ? setSummary(set) : ""}
            </p>
          </div>
        );
      }}
    >
      <ul className="flex flex-col gap-2">
        {sets.map((set, index) => (
          <SortableItem
            as="li"
            key={set.id}
            id={set.id}
            handleLabel={`Déplacer la série ${index + 1} de ${exerciseName}`}
          >
            {(grip) => (
              <div className="flex items-center gap-2 rounded-xl bg-secondary p-1.5">
                {grip}
                <p className="min-w-0 flex-1 text-sm font-semibold tabular-nums">
                  <span className="text-muted-foreground">Série {index + 1}</span>
                  <br />
                  {setSummary(set)}
                </p>
                <MoveButton
                  direction={-1}
                  label={`Monter la série ${index + 1} de ${exerciseName}`}
                  blocked={index === 0}
                  focusKey={`reorder-set-up:${set.id}`}
                  onClick={() => moveBy(set.id, -1)}
                  onBlocked={() => moveBy(set.id, -1)}
                />
                <MoveButton
                  direction={1}
                  label={`Descendre la série ${index + 1} de ${exerciseName}`}
                  blocked={index === sets.length - 1}
                  focusKey={`reorder-set-down:${set.id}`}
                  onClick={() => moveBy(set.id, 1)}
                  onBlocked={() => moveBy(set.id, 1)}
                />
              </div>
            )}
          </SortableItem>
        ))}
      </ul>
    </SortableList>
  );
}
