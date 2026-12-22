"use client";

import { useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import { Minimize2 } from "lucide-react";
import { cn } from "cn";
import { Sheet, SheetClose, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { formatCablePositions } from "@/domain/cable";
import { restAfterExercise, restAfterSet } from "@/domain/set-rest";
import { NumberField } from "@/components/number-field";
import { totalWeight } from "@/domain/weight-step";
import type { ExerciseItem, RestItem, WorkoutItem, WorkoutSet } from "@/domain/workout";
import { formatNumber } from "@/lib/format";
import { INERT_LOOK } from "./inert-look";
import { SetRestRow } from "./set-rest-row";
import { REPS_LABEL, weightLabel } from "./set-row";
import { TimerBanner } from "./timer-banner";
import type { EndedRest, RestTimerControls } from "./use-session-timer";

/** Distance horizontale (px) à partir de laquelle un glissement change de série. */
const SWIPE_THRESHOLD = 60;

interface Position {
  exercise: ExerciseItem;
  set: WorkoutSet;
  /** Rang de la série dans son exercice, à partir de 0. */
  rank: number;
}

/** Les séries de la séance à plat, dans l'ordre : c'est ce que le mode parcourt une à une. */
export function flattenSets(exercises: readonly ExerciseItem[]): Position[] {
  return exercises.flatMap((exercise) =>
    exercise.sets.map((set, rank) => ({ exercise, set, rank })),
  );
}

/**
 * Où amener l'utilisateur en changeant de mode (#106) : la première série non validée, sinon la
 * dernière (tout est validé). 0 sans série.
 */
export function firstUnvalidatedSet(positions: readonly Pick<Position, "set">[]): number {
  const index = positions.findIndex((position) => !position.set.done);
  return index >= 0 ? index : Math.max(0, positions.length - 1);
}

/** Position de la première série de l'exercice à l'indice `exerciseIndex` (borné), dans `positions`. */
export function firstSetOfExercise(
  exercises: readonly ExerciseItem[],
  positions: readonly Position[],
  exerciseIndex: number,
): number {
  const target = exercises.filter((exercise) => exercise.sets.length > 0).at(exerciseIndex);
  return Math.max(
    0,
    positions.findIndex((position) => position.exercise.id === target?.id),
  );
}

interface FullscreenSessionProps {
  open: boolean;
  /**
   * Annonces de l'écran de séance (chrono, fin de repos) : sa région `status` est derrière le
   * dialogue modal, donc inerte. Le dialogue en porte une copie tant qu'il est ouvert.
   */
  announcement: string;
  onClose: () => void;
  /** Élément à refocaliser à la fermeture : le bouton qui a ouvert le mode. */
  getReturnFocus: () => HTMLElement | null;
  /** Les éléments de la séance : les pauses entre exercices s'affichent sous la dernière série. */
  items: readonly WorkoutItem[];
  onChangeSet: (
    exercise: ExerciseItem,
    setId: string,
    patch: Partial<Omit<WorkoutSet, "id">>,
  ) => void;
  /** Chrono des pauses : le même que celui de l'écran de séance. */
  timer: RestTimerControls;
  /** Le bandeau du chrono : l'écran de séance y cherche le focus quand un repos finit. */
  bannerRef?: Ref<HTMLElement>;
  /** Le dernier repos fini alors que ce bandeau avait le focus. */
  endedRest?: EndedRest | null;
}

/**
 * Les séries une à une, en plein écran (#68). Navigation au glissement horizontal (raccourci au
 * doigt) et par les boutons « Précédente » / « Suivante », qui sont l'accès sans geste (WCAG
 * 2.5.1, 2.5.7). L'indicateur « Série n / total » est le titre du dialogue, et reçoit le focus à
 * l'ouverture.
 */
export function FullscreenSession({
  open,
  announcement: screenAnnouncement,
  onClose,
  getReturnFocus,
  items,
  onChangeSet,
  timer,
  bannerRef,
  endedRest = null,
}: FullscreenSessionProps) {
  const exercises = useMemo(
    () => items.filter((item): item is ExerciseItem => item.type === "exercise"),
    [items],
  );
  const positions = useMemo(() => flattenSets(exercises), [exercises]);
  const [requested, setIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [announcement, setAnnouncement] = useState("");
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const total = positions.length;
  // Une série supprimée ailleurs ne laisse pas la position hors liste.
  const index = Math.min(requested, Math.max(0, total - 1));
  const current = positions[index];

  // Chaque ouverture démarre sur la première série non validée, sinon la dernière (ajustement
  // pendant le rendu, pas dans un effet).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setIndex(firstUnvalidatedSet(positions));
      setAnnouncement("");
    }
  }

  function go(next: number, say?: string) {
    const bounded = Math.min(Math.max(next, 0), total - 1);
    if (bounded === index) return;
    // La carte change : un contrôle qui avait le focus disparaît avec elle, le titre le reprend.
    if (panel.current?.contains(document.activeElement)) {
      requestAnimationFrame(() => heading.current?.focus());
    }
    setDirection(bounded > index ? 1 : -1);
    setIndex(bounded);
    const target = positions[bounded];
    setAnnouncement(
      say ??
        (target
          ? `Série ${bounded + 1} sur ${total}, ${target.exercise.exercise.name}, série ${target.rank + 1} sur ${target.exercise.sets.length}`
          : ""),
    );
  }

  /**
   * Le bandeau disparaît avec le chrono : le focus passe au chrono de ce repos (série ou pause entre
   * exercices) s'il est affiché, sinon au titre.
   */
  function focusRest(id: string, options?: FocusOptions) {
    const toggle = container.current?.querySelector<HTMLElement>(`[data-focus="set-rest:${id}"]`);
    (toggle ?? heading.current)?.focus(options);
  }

  function stopTimer() {
    // Le focus part avant l'arrêt : le bouton « Arrêter » disparaît au rendu suivant, et déplacer le
    // focus après risquerait de le laisser tomber sur <body> (WCAG 2.4.3).
    if (timer.runningId !== null) focusRest(timer.runningId);
    timer.onStop();
  }

  // Dès que le bandeau est retiré, avant que le dialogue ne ramène à lui un focus qu'il croit perdu.
  const focusEndedRest = useEffectEvent((rest: EndedRest) =>
    focusRest(rest.id, { preventScroll: rest.preventScroll }),
  );
  useLayoutEffect(() => {
    if (endedRest) focusEndedRest(endedRest);
  }, [endedRest]);

  function onPointerDown(event: React.PointerEvent) {
    // Un second doigt (pincement) ne démarre pas un autre glissement.
    if (event.isPrimary === false) return;
    // À la souris, glisser dans un champ sélectionne son texte : pas de changement de série.
    if (event.pointerType === "mouse" && (event.target as HTMLElement).closest("input")) return;
    swipe.current = { x: event.clientX, y: event.clientY };
  }

  function onPointerUp(event: React.PointerEvent) {
    if (event.isPrimary === false) return;
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    // Un geste surtout vertical est un défilement, pas un changement de série.
    if (Math.abs(dx) < SWIPE_THRESHOLD || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    go(index + (dx < 0 ? 1 : -1));
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        finalFocus={getReturnFocus}
        initialFocus={heading}
        className="inset-0 h-dvh max-h-none w-full max-w-none scroll-pt-24 gap-0 overflow-y-auto rounded-none border-0 bg-background data-[side=bottom]:inset-0 data-[side=bottom]:h-dvh motion-reduce:transition-none"
      >
        {timer.runningId !== null && (
          <TimerBanner
            ref={bannerRef}
            remaining={timer.remaining}
            paused={timer.paused}
            onPause={timer.onPause}
            onResume={timer.onResume}
            onStop={stopTimer}
          />
        )}
        <div
          ref={container}
          className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))]"
        >
          <div className="flex items-center justify-between gap-3">
            <SheetTitle
              ref={heading}
              tabIndex={-1}
              className="font-heading text-2xl font-bold tracking-wide uppercase"
            >
              {current ? `Série ${index + 1} / ${total}` : "Aucune série"}
            </SheetTitle>
            <SheetClose
              aria-label="Quitter le mode série par série"
              className="grid size-12 shrink-0 place-items-center rounded-[10px] border border-input bg-card hover:bg-secondary"
            >
              <Minimize2 size={22} aria-hidden="true" />
            </SheetClose>
          </div>
          <p role="status" className="sr-only">
            {announcement}
          </p>
          <p role="status" className="sr-only">
            {screenAnnouncement}
          </p>

          {current ? (
            <div
              ref={panel}
              role="group"
              aria-label="Série en cours"
              onPointerDown={onPointerDown}
              onPointerUp={onPointerUp}
              onPointerCancel={() => (swipe.current = null)}
              className="flex flex-1 touch-pan-y flex-col gap-4"
            >
              <SetPanel
                // Une carte neuve par série : l'animation d'entrée repart, et le glissement aussi.
                key={current.set.id}
                direction={direction}
                position={current}
                betweenRest={
                  current.rank === current.exercise.sets.length - 1
                    ? restAfterExercise(items, current.exercise.id)
                    : undefined
                }
                onChange={(patch) => onChangeSet(current.exercise, current.set.id, patch)}
                timer={timer}
              />
            </div>
          ) : (
            <p className="text-muted-foreground">
              Ajoute des séries à la séance pour les parcourir.
            </p>
          )}

          {/* Une seule rangée d'icônes : premier exercice, série précédente, série suivante, dernier
              exercice. Les noms sont constants ; `aria-disabled` aux bornes garde le focus en place. */}
          <div className="grid grid-cols-4 gap-2">
            <NavButton
              label="Premier exercice"
              onClick={() => {
                const target = firstSetOfExercise(exercises, positions, 0);
                const name = positions[target]?.exercise.exercise.name ?? "";
                go(target, `Premier exercice, ${name}`);
                if (target === index) setAnnouncement(`Déjà sur le premier exercice, ${name}`);
              }}
            >
              <path d="M6 5v14M19 6v12l-9-6z" />
            </NavButton>
            <NavButton
              label="Série précédente"
              disabled={index === 0}
              onClick={() => go(index - 1)}
            >
              <path d="m15 6-6 6 6 6" />
            </NavButton>
            <NavButton
              label="Série suivante"
              disabled={index >= total - 1}
              onClick={() => go(index + 1)}
            >
              <path d="m9 6 6 6-6 6" />
            </NavButton>
            <NavButton
              label="Dernier exercice"
              onClick={() => {
                const target = firstSetOfExercise(exercises, positions, -1);
                const name = positions[target]?.exercise.exercise.name ?? "";
                go(target, `Dernier exercice, ${name}`);
                if (target === index) setAnnouncement(`Déjà sur le dernier exercice, ${name}`);
              }}
            >
              <path d="M18 5v14M5 6v12l9-6z" />
            </NavButton>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/**
 * Un bouton icône de la navigation (≥ 44 px). L'icône est décorative : le nom accessible est le
 * `aria-label`, constant. Aux bornes, `aria-disabled` plutôt que `disabled` : le focus ne se perd pas.
 */
function NavButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  /** Tracé SVG de l'icône (24 × 24). */
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-disabled={disabled}
      onClick={() => !disabled && onClick()}
      className={cn(
        "grid min-h-14 place-items-center rounded-xl border border-input bg-card aria-disabled:border-input/50",
        INERT_LOOK,
      )}
    >
      <svg
        width="24"
        height="24"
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
    </button>
  );
}

const FIELD_LABEL = "text-muted-foreground text-xs font-semibold tracking-wider uppercase";

/** Grand chiffre centré du mode plein écran ; fond « validée » sur une série faite. */
const fieldClass = (done: boolean) =>
  cn(
    "h-16 px-2 text-center text-3xl font-semibold tabular-nums md:text-3xl",
    done ? "bg-success-muted dark:bg-success-muted" : "bg-card dark:bg-card",
  );

function SetPanel({
  position,
  betweenRest,
  direction,
  onChange,
  timer,
}: {
  position: Position;
  /** Pause entre exercices qui suit l'exercice, affichée sous sa dernière série. */
  betweenRest?: RestItem;
  direction: 1 | -1;
  onChange: (patch: Partial<Omit<WorkoutSet, "id">>) => void;
  timer: FullscreenSessionProps["timer"];
}) {
  const { exercise, set, rank } = position;
  const { name, equipment, description, cablePositions, unilateral } = exercise.exercise;
  const where = `série ${rank + 1} de ${name}`;
  const rest = restAfterSet(exercise, rank);
  const detailCables = set.cablePositions ?? cablePositions;

  return (
    <div
      className={cn(
        "flex flex-1 flex-col gap-4",
        "motion-safe:animate-in motion-safe:duration-200 motion-safe:fade-in-0",
        direction === 1 ? "motion-safe:slide-in-from-right-8" : "motion-safe:slide-in-from-left-8",
      )}
    >
      <div className="flex flex-col gap-1">
        <h3 className="font-heading text-3xl leading-tight font-bold break-words">{name}</h3>
        <p className="text-base text-muted-foreground">
          Série {rank + 1} sur {exercise.sets.length}
          {equipment && <> · {equipment}</>}
          {unilateral && <> · à gauche puis à droite</>}
        </p>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
        {(set.label || detailCables) && (
          <p className="mt-1 self-start rounded-md bg-accent px-2 py-1 text-base font-semibold text-accent-foreground">
            {set.label}
            {set.label && detailCables && " · "}
            {detailCables && (
              <>
                {detailCables.length > 1 ? "Poulies" : "Poulie"} :{" "}
                <span className="tabular-nums">{formatCablePositions(detailCables)}</span>
              </>
            )}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 items-start gap-3">
        <NumberField
          // La clé change avec la série : le champ repart de sa valeur, pas du texte de la précédente.
          key={`reps-${set.id}`}
          label={<span className={FIELD_LABEL}>{REPS_LABEL}</span>}
          name={`${REPS_LABEL}, ${where}`}
          min={0}
          integer
          value={set.reps}
          onValue={(reps) => onChange({ reps })}
          className="gap-1"
          inputClassName={fieldClass(set.done)}
        />
        <div className="flex min-w-0 flex-col gap-1">
          <NumberField
            key={`weight-${set.id}`}
            label={
              <span className={FIELD_LABEL}>
                {weightLabel(set.unit)}
                {/* Repère visuel : le total, sous le champ, dit la même chose en clair. */}
                {set.multiplier === 2 && <span aria-hidden="true"> · ×2</span>}
              </span>
            }
            name={`${weightLabel(set.unit)}, ${where}`}
            min={0}
            value={set.weight}
            onValue={(weight) => onChange({ weight })}
            className="gap-1"
            inputClassName={fieldClass(set.done)}
          />
          {set.multiplier === 2 && (
            <p className="text-center text-sm text-muted-foreground">
              Total <b className="tabular-nums">{formatNumber(totalWeight(set))}</b> {set.unit}
            </p>
          )}
        </div>
      </div>

      <button
        type="button"
        aria-pressed={set.done}
        aria-label={`Valider la ${where}`}
        onClick={() => onChange({ done: !set.done })}
        className={cn(
          "inline-flex min-h-16 items-center justify-center gap-2 rounded-xl border-2 text-xl font-semibold",
          set.done
            ? "border-success bg-success text-success-foreground"
            : "border-input bg-card text-foreground",
        )}
      >
        <span aria-hidden="true">{set.done ? "✓ Valider" : "Valider"}</span>
      </button>

      {rest > 0 && (
        <SetRestRow
          setId={set.id}
          setNumber={rank + 1}
          durationSec={rest}
          running={timer.runningId === set.id}
          paused={timer.runningId === set.id && timer.paused}
          remaining={timer.remaining}
          onStart={() => timer.onStart(set.id, rest)}
          onPause={timer.onPause}
          onResume={timer.onResume}
          onReset={timer.onReset}
        />
      )}

      {betweenRest && (
        <SetRestRow
          setId={betweenRest.id}
          setNumber={rank + 1}
          where="avant l'exercice suivant"
          durationSec={betweenRest.durationSec}
          running={timer.runningId === betweenRest.id}
          paused={timer.runningId === betweenRest.id && timer.paused}
          remaining={timer.remaining}
          onStart={() => timer.onStart(betweenRest.id, betweenRest.durationSec)}
          onPause={timer.onPause}
          onResume={timer.onResume}
          onReset={timer.onReset}
        />
      )}
    </div>
  );
}
