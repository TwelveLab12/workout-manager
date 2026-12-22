"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { createEmptyTemplate, createWorkout, type OperationResult } from "@/domain/operations";
import type { LockIssue, WorkoutIssue } from "@/domain/rules";
import type { Workout } from "@/domain/workout";
import { nextTemplateName } from "@/features/templates/template-name";
import { toLocalDate } from "@/lib/format";
import type { WorkoutRepository } from "@/lib/repositories/workout-repository";

/** Un changement du domaine appliqué à la séance courante (voir `src/domain/operations.ts`). */
export type Change = (workout: Workout) => OperationResult | Workout;

/** Ce que donne un changement sur cette séance : accepté ou refusé par le domaine. */
export function outcomeOf(change: Change, workout: Workout): OperationResult {
  const result = change(workout);
  return "ok" in result ? result : { ok: true, workout: result };
}

export interface UndoState {
  message: string;
  /** Séance telle qu'elle était avant le changement annulable. */
  snapshot: Workout;
  /** Change à chaque changement annulable : sert de clé pour relancer le délai d'affichage. */
  id: number;
}

export type SessionState =
  | { status: "loading" }
  | { status: "not-found" }
  | { status: "error" }
  | {
      status: "ready";
      workout: Workout;
      /** 0 tant que la séance est telle qu'elle a été chargée ; +1 à chaque changement. */
      version: number;
      undo: UndoState | null;
      /** Problèmes du dernier changement refusé par le domaine, `null` s'il a été accepté. */
      rejected: (WorkoutIssue | LockIssue)[] | null;
    };

/** La séance une fois chargée. */
export type ReadyState = Extract<SessionState, { status: "ready" }>;

type Action =
  | { type: "loaded"; workout: Workout }
  | { type: "missing" }
  | { type: "failed" }
  | { type: "apply"; change: Change; undoMessage?: string; now: string }
  | { type: "undo"; now: string }
  | { type: "dismiss-undo" };

function reducer(state: SessionState, action: Action): SessionState {
  switch (action.type) {
    case "loaded":
      return {
        status: "ready",
        workout: action.workout,
        version: 0,
        undo: null,
        rejected: null,
      };
    case "missing":
      return { status: "not-found" };
    case "failed":
      return { status: "error" };
    case "dismiss-undo":
      return state.status === "ready" && state.undo ? { ...state, undo: null } : state;
    case "apply": {
      if (state.status !== "ready") return state;
      const outcome = outcomeOf(action.change, state.workout);
      if (!outcome.ok) return { ...state, rejected: outcome.issues };
      return {
        ...state,
        workout: outcome.workout,
        version: state.version + 1,
        // Un changement plus récent invalide l'annulation précédente : restaurer l'ancien état
        // écraserait ce changement.
        undo: action.undoMessage
          ? { message: action.undoMessage, snapshot: state.workout, id: (state.undo?.id ?? 0) + 1 }
          : null,
        rejected: null,
      };
    }
    case "undo": {
      if (state.status !== "ready" || !state.undo) return state;
      return {
        ...state,
        // La restauration est une nouvelle écriture : `updatedAt` avance pour rester la plus
        // récente aux yeux de la synchro (last-write-wins).
        workout: { ...state.undo.snapshot, updatedAt: action.now },
        version: state.version + 1,
        undo: null,
        rejected: null,
      };
    }
  }
}

export interface LoadOptions {
  repository: WorkoutRepository;
  /** Séance à ouvrir ; sans identifiant, la séance du jour (reprise ou nouvelle). */
  workoutId: string | null;
  clock: () => Date;
  /**
   * Routine neuve (ADR 0045) : si aucune séance ne porte `workoutId`, une routine vide s'ouvre sous
   * cet identifiant, au lieu de « introuvable ».
   */
  newTemplate?: boolean;
}

/**
 * Séance « en cours » aujourd'hui : non terminée, et soit datée d'aujourd'hui, soit modifiée
 * aujourd'hui (on lui a donné une autre date). Une séance non terminée oubliée depuis la veille ne
 * l'est pas : elle ne capte pas la journée.
 */
export function isRunningToday(workout: Workout, today: string): boolean {
  return (
    !workout.template &&
    !workout.endedAt &&
    (workout.date === today || toLocalDate(new Date(workout.updatedAt)) === today)
  );
}

/**
 * Charge la séance demandée, ou la séance du jour : la plus récente en cours aujourd'hui (voir
 * `isRunningToday`), sinon une séance neuve. Une séance neuve n'est enregistrée qu'à son premier
 * changement, pour ne pas remplir l'historique de séances vides ; une routine neuve non plus, pour ne
 * pas remplir la liste des routines.
 */
export async function loadSession({
  repository,
  workoutId,
  clock,
  newTemplate = false,
}: LoadOptions): Promise<{ type: "loaded"; workout: Workout } | { type: "missing" }> {
  const now = clock();
  if (workoutId) {
    const workout = await repository.get(workoutId);
    if (workout) return { type: "loaded", workout };
    if (!newTemplate) return { type: "missing" };
    return {
      type: "loaded",
      workout: createEmptyTemplate({
        id: workoutId,
        date: toLocalDate(now),
        name: nextTemplateName(await repository.list()),
        now: now.toISOString(),
      }),
    };
  }
  const today = toLocalDate(now);
  const running = (await repository.list())
    .filter((workout) => isRunningToday(workout, today))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return {
    type: "loaded",
    workout:
      running ?? createWorkout({ id: crypto.randomUUID(), date: today, now: now.toISOString() }),
  };
}

export interface UseWorkoutSessionOptions {
  repository: WorkoutRepository;
  workoutId: string | null;
  /** Routine neuve, ouverte en brouillon sous `workoutId` (voir `LoadOptions`). */
  newTemplate?: boolean;
  /**
   * Seule source de temps de la séance, injectable pour les tests. Comme `repository`, elle doit rester
   * la même pendant toute la vie de l'écran : en changer recharge la séance.
   */
  clock?: () => Date;
}

const defaultClock = () => new Date();

export function useWorkoutSession({
  repository,
  workoutId,
  newTemplate = false,
  clock = defaultClock,
}: UseWorkoutSessionOptions) {
  const [state, dispatch] = useReducer(reducer, { status: "loading" } as SessionState);
  const [saveError, setSaveError] = useState(false);
  const savedVersion = useRef(0);
  const writes = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    let cancelled = false;
    loadSession({ repository, workoutId, clock, newTemplate }).then(
      (action) => {
        if (!cancelled) dispatch(action);
      },
      () => {
        if (!cancelled) dispatch({ type: "failed" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [repository, workoutId, clock, newTemplate]);

  // Chaque version est écrite, à la suite de la précédente : l'ordre des écritures suit l'ordre
  // des changements même si l'utilisateur enchaîne les appuis plus vite qu'IndexedDB ne répond.
  useEffect(() => {
    if (state.status !== "ready" || state.version === savedVersion.current) return;
    savedVersion.current = state.version;
    const workout = state.workout;
    writes.current = writes.current
      .then(() => repository.save(workout))
      .then(
        () => setSaveError(false),
        () => setSaveError(true),
      );
  }, [state, repository]);

  const apply = useCallback(
    (change: Change, undoMessage?: string) =>
      dispatch({ type: "apply", change, undoMessage, now: clock().toISOString() }),
    [clock],
  );
  const undo = useCallback(() => dispatch({ type: "undo", now: clock().toISOString() }), [clock]);
  const dismissUndo = useCallback(() => dispatch({ type: "dismiss-undo" }), []);
  /** L'instant présent, lu sur la même horloge que le reste de la séance. */
  const now = () => clock().toISOString();

  return { state, saveError, apply, undo, dismissUndo, now };
}
