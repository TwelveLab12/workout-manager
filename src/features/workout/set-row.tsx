"use client";

import { useRef, useState } from "react";
import { cn } from "cn";
import type { WorkoutSet } from "@/domain/workout";
import { NumberField } from "@/components/number-field";
import { totalWeight } from "@/domain/weight-step";
import { formatNumber } from "@/lib/format";

/** Largeur de la zone « Supprimer » découverte en glissant la ligne vers la gauche. */
const REVEAL = 88;

/**
 * Libellés des colonnes de la ligne, affichés en en-tête de la carte : le nom de chaque champ commence
 * par eux (WCAG 2.5.3), suivi de la série (« Reps, série 2 de Squat »).
 */
export const REPS_LABEL = "Reps";
export const weightLabel = (unit: WorkoutSet["unit"]) => `Poids ${unit}`;

/** Grand chiffre centré, lisible d'un coup d'œil ; fond « validée » sur une série faite. */
const fieldClass = (done: boolean) =>
  cn(
    "h-12 px-1 text-center text-xl font-semibold tabular-nums md:text-xl max-[360px]:text-lg",
    done ? "bg-success-muted dark:bg-success-muted" : "bg-card dark:bg-card",
  );

interface SetRowProps {
  /** Nom de l'exercice : sans lui, « série 1 » désignerait un bouton par exercice. */
  exerciseName: string;
  set: WorkoutSet;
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
  /** Modèle de séance : rien à valider, la case disparaît. */
  template?: boolean;
}

/**
 * Une série : numéro, répétitions, poids, validation, puis ses actions (variante, pause, duplication,
 * suppression) sous la ligne. Glisser la ligne vers la gauche découvre « Supprimer » : raccourci au
 * doigt, le bouton « Supprimer » de la barre d'actions est l'accès sans geste (WCAG 2.5.1).
 */
export function SetRow({
  exerciseName,
  set,
  index,
  onChange,
  isLast,
  details,
  onVariant,
  onRest,
  onDuplicate,
  onDelete,
  template,
}: SetRowProps) {
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ startX: number; base: number; moved: boolean } | null>(null);
  const number = index + 1;
  const where = `série ${number} de ${exerciseName}`;

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (target.closest("button")) return;
    // À la souris, glisser dans un champ sélectionne son texte. Au doigt, le balayage part aussi
    // d'un champ : les champs couvrent presque toute la ligne.
    if (event.pointerType === "mouse" && target.closest("input")) return;
    drag.current = { startX: event.clientX, base: open ? -REVEAL : 0, moved: false };
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current) return;
    const delta = event.clientX - current.startX;
    if (Math.abs(delta) > 6 && !current.moved) {
      current.moved = true;
      // Capté seulement une fois le balayage engagé : un simple appui donne le focus au champ.
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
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
      <div role="group" aria-label={`Actions de la ${where}`} className="flex items-center gap-1">
        <ActionButton
          onClick={onVariant}
          label={`Modifier la ${where}`}
          focus={`set:${set.id}`}
          icon={<PencilIcon />}
        >
          Modifier
        </ActionButton>
        {!isLast && (
          <ActionButton onClick={onRest} label={`Pause après la ${where}`} icon={<TimerIcon />}>
            Pause
          </ActionButton>
        )}
        <ActionButton onClick={onDuplicate} label={`Dupliquer la ${where}`} icon={<CopyIcon />}>
          Dupliquer
        </ActionButton>
        <ActionButton
          onClick={onDelete}
          label={`Supprimer la ${where}`}
          destructive
          icon={<TrashIcon />}
        >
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
          <NumberField
            name={`${REPS_LABEL}, ${where}`}
            min={0}
            integer
            value={set.reps}
            onValue={(reps) => onChange({ reps })}
            inputClassName={fieldClass(set.done && !template)}
          />
          <div className="flex min-w-0 flex-col gap-0.5">
            <NumberField
              name={`${weightLabel(set.unit)}, ${where}`}
              min={0}
              value={set.weight}
              onValue={(weight) => onChange({ weight })}
              inputClassName={fieldClass(set.done && !template)}
            />
            {set.multiplier === 2 && (
              <p className="text-muted-foreground h-4 text-center text-xs leading-4">
                Total <b className="tabular-nums">{formatNumber(totalWeight(set))}</b> {set.unit}
              </p>
            )}
          </div>
          {template ? (
            <span />
          ) : (
            <button
              type="button"
              aria-pressed={set.done}
              aria-label={`Valider la ${where}`}
              data-focus={`validate:${set.id}`}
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
          )}
        </div>
      </div>
    </div>
  );
}

interface ReadOnlySetRowProps {
  exerciseName: string;
  set: WorkoutSet;
  index: number;
  details?: React.ReactNode;
}

/**
 * Une série d'une séance terminée : les mêmes informations que `SetRow`, en texte. L'état validé
 * est écrit (« Validée » / « Non validée »), pas seulement porté par la couleur (RGAA 3.1).
 */
export function ReadOnlySetRow({ exerciseName, set, index, details }: ReadOnlySetRowProps) {
  const number = index + 1;
  const cell =
    "bg-secondary grid h-12 place-items-center rounded-[10px] text-xl font-semibold tabular-nums";
  return (
    <div
      role="group"
      aria-label={`Série ${number} de ${exerciseName}`}
      className="flex flex-col gap-1"
    >
      {details}
      <div className="grid grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-start gap-2">
        <span
          aria-hidden="true"
          className="font-heading text-muted-foreground grid h-12 place-items-center text-lg font-semibold"
        >
          {number}
        </span>
        <p className={cn(cell, set.done && "bg-success-muted")}>
          {set.reps}
          <span className="sr-only"> répétitions</span>
        </p>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className={cn(cell, set.done && "bg-success-muted")}>
            {formatNumber(set.weight)}
            <span className="sr-only"> {set.unit}</span>
          </p>
          {set.multiplier === 2 && (
            <p className="text-muted-foreground h-4 text-center text-xs leading-4">
              Total <b className="tabular-nums">{formatNumber(totalWeight(set))}</b> {set.unit}
            </p>
          )}
        </div>
        <p
          className={cn(
            "mt-0.5 grid size-11 place-items-center justify-self-end rounded-[10px] border-2 text-lg",
            set.done
              ? "border-success bg-success text-success-foreground"
              : "border-input text-muted-foreground",
          )}
        >
          <span aria-hidden="true">{set.done ? "✓" : "–"}</span>
          <span className="sr-only">{set.done ? "Validée" : "Non validée"}</span>
        </p>
      </div>
    </div>
  );
}

function ActionButton({
  onClick,
  label,
  focus,
  destructive,
  icon,
  children,
}: {
  onClick: () => void;
  label: string;
  focus?: string;
  destructive?: boolean;
  icon: React.ReactNode;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      data-focus={focus}
      className={cn(
        "hover:bg-secondary flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[10px] px-1 text-xs font-semibold",
        destructive ? "text-destructive" : "text-foreground",
      )}
    >
      {icon}
      {/* Le nom accessible est `aria-label` (il contient ce texte, WCAG 2.5.3) ; l'icône est décorative. */}
      <span aria-hidden="true" className="max-[360px]:hidden">
        {children}
      </span>
    </button>
  );
}

function Icon({ children }: { children: React.ReactNode }) {
  return (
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
      {children}
    </svg>
  );
}

const PencilIcon = () => (
  <Icon>
    <path d="M4 20h4L19 9l-4-4L4 16v4z" />
    <path d="M13.5 6.5l4 4" />
  </Icon>
);
const TimerIcon = () => (
  <Icon>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 9v4l2.5 2.5M9.5 2.5h5" />
  </Icon>
);
const CopyIcon = () => (
  <Icon>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V6a2 2 0 0 1 2-2h9" />
  </Icon>
);
const TrashIcon = () => (
  <Icon>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </Icon>
);
