"use client";

import { useRef, useState } from "react";
import { cn } from "cn";
import type { WorkoutSet } from "@/domain/workout";
import { stepWeight, totalWeight } from "@/domain/weight-step";
import { formatNumber } from "@/lib/format";
import { Stepper } from "./stepper";

/** Largeur de la zone « Supprimer » découverte en glissant la ligne vers la gauche. */
const REVEAL = 88;

interface SetRowProps {
  /** Nom de l'exercice : sans lui, « série 1 » désignerait un bouton par exercice. */
  exerciseName: string;
  set: WorkoutSet;
  /** Pas des boutons − / + du poids. */
  weightStep: number;
  /** Position de la série dans l'exercice, à partir de 0. */
  index: number;
  onChange: (patch: Partial<Omit<WorkoutSet, "id">>) => void;
  /** Pas de « Pause » pour la dernière série : la pause entre exercices prend le relais. */
  isLast: boolean;
  /** Libellé et poulie propres à la série, affichés entre les actions et la ligne. */
  details?: React.ReactNode;
  onVariant: () => void;
  onRest: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

/**
 * Une série : numéro, répétitions, poids, validation, puis ses actions (variante, pause, duplication,
 * suppression) sous la ligne. Glisser la ligne vers la gauche découvre « Supprimer » : raccourci au
 * doigt, le bouton « Supprimer » de la barre d'actions est l'accès sans geste (WCAG 2.5.1).
 */
export function SetRow({
  exerciseName,
  set,
  weightStep,
  index,
  onChange,
  isLast,
  details,
  onVariant,
  onRest,
  onDuplicate,
  onDelete,
}: SetRowProps) {
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ startX: number; base: number; moved: boolean } | null>(null);
  const number = index + 1;
  const where = `série ${number} de ${exerciseName}`;

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("button")) return;
    drag.current = { startX: event.clientX, base: open ? -REVEAL : 0, moved: false };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current) return;
    const delta = event.clientX - current.startX;
    if (Math.abs(delta) > 6) current.moved = true;
    if (!current.moved) return;
    setDragging(true);
    setOffset(Math.min(0, Math.max(-REVEAL, current.base + delta)));
  }

  function onPointerEnd() {
    const current = drag.current;
    drag.current = null;
    if (!current?.moved) return;
    const reveal = offset < -REVEAL / 2;
    setDragging(false);
    setOpen(reveal);
    setOffset(reveal ? -REVEAL : 0);
  }

  return (
    <div className="flex flex-col gap-1">
      <div role="group" aria-label={`Actions de la ${where}`} className="flex gap-1">
        <ActionButton onClick={onVariant} label={`Modifier la ${where}`} focus={`set:${set.id}`}>
          Modifier
        </ActionButton>
        {!isLast && (
          <ActionButton onClick={onRest} label={`Pause après la ${where}`}>
            Pause
          </ActionButton>
        )}
        <ActionButton onClick={onDuplicate} label={`Dupliquer la ${where}`}>
          Dupliquer
        </ActionButton>
        <ActionButton onClick={onDelete} label={`Supprimer la ${where}`} destructive>
          Supprimer
        </ActionButton>
      </div>
      {details}
      <div
        className="relative touch-pan-y overflow-hidden rounded-[10px]"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        <button
          type="button"
          onClick={onDelete}
          // Raccourci gestuel seulement : hors de l'arbre d'accessibilité et du parcours clavier, le
          // bouton « Supprimer » de la barre d'actions fait le même travail.
          aria-hidden="true"
          tabIndex={-1}
          inert={!open}
          className="bg-destructive text-destructive-foreground absolute inset-y-0 right-0 flex items-center justify-center rounded-[10px] text-sm font-semibold"
          style={{ width: REVEAL }}
        >
          <span>
            Supprimer <span className="sr-only">la {where}</span>
          </span>
        </button>
        <div
          className={cn(
            "bg-card relative grid grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-start gap-2",
            !dragging && "motion-safe:transition-transform motion-safe:duration-200",
          )}
          style={{ transform: `translateX(${offset}px)` }}
        >
          <span
            aria-hidden="true"
            className="font-heading text-muted-foreground grid h-12 place-items-center text-lg font-semibold"
          >
            {number}
          </span>
          <Stepper
            label={`Répétitions, ${where}`}
            value={String(set.reps)}
            onStep={(direction) => onChange({ reps: Math.max(0, set.reps + direction) })}
            className={set.done ? "bg-success-muted" : undefined}
          />
          <div className="flex min-w-0 flex-col gap-0.5">
            <Stepper
              label={`Poids en ${set.unit}, ${where}`}
              value={formatNumber(set.weight)}
              onStep={(direction) =>
                onChange({ weight: stepWeight(set.weight, direction, weightStep) })
              }
              className={set.done ? "bg-success-muted" : undefined}
            />
            {set.multiplier === 2 && (
              <p className="text-muted-foreground h-4 text-center text-xs leading-4">
                Total <b className="tabular-nums">{formatNumber(totalWeight(set))}</b> {set.unit}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-pressed={set.done}
            aria-label={`Valider la ${where}`}
            onClick={() => onChange({ done: !set.done })}
            className={cn(
              "mt-0.5 grid size-11 place-items-center justify-self-end rounded-[10px] border-2 text-lg",
              set.done
                ? "border-success bg-success text-success-foreground"
                : "border-input bg-card text-transparent",
            )}
          >
            <span aria-hidden="true">✓</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function ActionButton({
  onClick,
  label,
  focus,
  destructive,
  children,
}: {
  onClick: () => void;
  label: string;
  focus?: string;
  destructive?: boolean;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      data-focus={focus}
      className={cn(
        "hover:bg-secondary min-h-11 flex-1 rounded-[10px] px-1 text-sm font-semibold",
        destructive ? "text-destructive" : "text-foreground",
      )}
    >
      {children}
    </button>
  );
}
