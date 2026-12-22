"use client";

import { findExercise } from "@/domain/find-exercise";
import {
  duplicateSet,
  finishWorkout,
  moveExercise,
  moveSet,
  removeExercise,
  removeRest,
  removeSet,
  reopenWorkout,
  updateSet,
} from "@/domain/operations";
import { hasRest, restToStart } from "@/domain/set-rest";
import type { ExerciseItem, Workout, WorkoutSet } from "@/domain/workout";
import {
  focusKeysAfterExerciseRemoved,
  focusKeysAfterRestRemoved,
  focusKeysAfterSetRemoved,
} from "./focus-targets";
import type { EditableSession } from "./sheets/sheet-state";
import type { SessionFocus } from "./use-session-focus";
import type { SessionTimer } from "./use-session-timer";
import type { UndoState } from "./use-workout-session";

interface SessionCommandsOptions {
  session: EditableSession & {
    undo: UndoState | null;
    /** Annule le dernier changement annulable. */
    onUndo: () => void;
  };
  focus: SessionFocus;
  timer: SessionTimer;
  announce: (text: string) => void;
}

/**
 * Les commandes de la séance qui se font sans feuille : chacune change la séance, et dit au chrono et
 * au focus ce qu'ils ont à faire.
 */
export function useSessionCommands({ session, focus, timer, announce }: SessionCommandsOptions) {
  // Sans aucun hook ici, React Compiler sauterait cette fonction : les commandes changeraient à chaque rendu.
  "use memo";
  const { workout, undo, apply, onUndo, now } = session;
  const { runningId } = timer.controls;

  /** Arrête le chrono si le changement retire la pause en cours. */
  function stopTimerIfRemoved(next: Workout) {
    if (runningId && !hasRest(next.items, runningId)) timer.stop();
  }

  function deleteExercise(exerciseId: string) {
    const preview = removeExercise(workout, exerciseId, now());
    if (preview.ok) stopTimerIfRemoved(preview.workout);
    focus.moveFocusAfterRemoval({
      focusKeys: focusKeysAfterExerciseRemoved(workout.items, exerciseId),
      focusKeysIfUndone: [`exercise:${exerciseId}`],
    });
    apply((w) => removeExercise(w, exerciseId, now()), "Exercice supprimé");
  }

  function deleteSet(exerciseId: string, setId: string) {
    const preview = removeSet(workout, exerciseId, setId, now());
    if (preview.ok) stopTimerIfRemoved(preview.workout);
    const sets = findExercise(workout.items, exerciseId)?.sets ?? [];
    focus.moveFocusAfterRemoval({
      focusKeys: focusKeysAfterSetRemoved({ id: exerciseId, sets }, setId),
      focusKeysIfUndone: [`set:${setId}`, `add-set:${exerciseId}`],
    });
    apply((w) => removeSet(w, exerciseId, setId, now()), "Série supprimée");
  }

  /** Une série déplacée en dernière position, ou qui le devient, perd sa pause (ADR 0014). */
  function reorderSet(exerciseId: string, setId: string, toIndex: number) {
    const preview = moveSet(workout, exerciseId, setId, toIndex, now());
    if (preview.ok) stopTimerIfRemoved(preview.workout);
    apply((w) => moveSet(w, exerciseId, setId, toIndex, now()));
  }

  /**
   * Valider une série lance sa pause si aucune ne court déjà (ADR 0014) ; la dernière série lance
   * la pause entre exercices qui suit l'exercice, s'il y en a une (ADR 0028). La dévalider coupe le
   * chrono qui tourne pour elle.
   */
  function changeSet(
    exercise: ExerciseItem,
    setId: string,
    patch: Partial<Omit<WorkoutSet, "id">>,
  ) {
    apply((w) => updateSet(w, exercise.id, setId, patch, now()));
    timer.afterSetChange(restToStart(workout.items, exercise, setId), patch.done);
  }

  function deleteRest(restId: string) {
    if (runningId === restId) timer.stop();
    focus.moveFocusAfterRemoval({
      focusKeys: focusKeysAfterRestRemoved(workout.items, restId),
      focusKeysIfUndone: [`rest:${restId}`],
    });
    apply((w) => removeRest(w, restId, now()), "Pause supprimée");
  }

  function undoLast() {
    stopTimerIfRemoved(undo?.snapshot ?? workout);
    onUndo();
    focus.moveFocusAfterUndo();
  }

  /** Le bouton « Terminer » (ou « Reprendre ») disparaît : le focus passe à l'état qui le remplace. */
  function finish() {
    timer.stop();
    apply((w) => finishWorkout(w, now()));
    focus.moveFocusTo(["session-ended"]);
  }

  function resume() {
    apply((w) => reopenWorkout(w, now()));
    announce("Séance reprise");
    focus.moveFocusTo(["finish"]);
  }

  return {
    deleteExercise,
    deleteSet,
    deleteRest,
    changeSet,
    duplicateSet: (exerciseId: string, setId: string) =>
      apply((w) => duplicateSet(w, exerciseId, setId, crypto.randomUUID(), now())),
    moveExercise: (id: string, toIndex: number) =>
      apply((w) => moveExercise(w, id, toIndex, now())),
    moveSet: reorderSet,
    undoLast,
    finish,
    resume,
  };
}
