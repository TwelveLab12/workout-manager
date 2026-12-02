"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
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
import type { Preferences } from "@/domain/preferences";
import { countItemsSets } from "@/domain/set-count";
import { hasRest, restToStart } from "@/domain/set-rest";
import type { ExerciseItem, Workout, WorkoutSet } from "@/domain/workout";
import { findFocusTarget } from "@/lib/focus";
import { scrollBehavior } from "@/lib/motion";
import { getWorkoutRepository } from "@/lib/repositories/get-workout-repository";
import type { WorkoutRepository } from "@/lib/repositories/workout-repository";
import { usePreferences } from "@/features/preferences/use-preferences";
import { LoadState } from "@/components/load-state";
import { NAV_ITEMS } from "@/features/navigation/nav-items";
import { PageHeader } from "@/features/navigation/page-header";
import { NEW_TEMPLATE_LABEL } from "@/features/templates/new-template";
import { templateName } from "@/features/templates/template-name";
import { templateSummary } from "@/features/templates/template-preview";
import { BottomBar, ReorderBar } from "./bottom-bar";
import { afterExerciseRemoved, afterRestRemoved, afterSetRemoved } from "./focus-targets";
import { firstUnvalidatedSet, flattenSets, FullscreenSession } from "./fullscreen-session";
import { backLink, defaultTitle, documentTitle, sessionLabel } from "./session-heading";
import { SessionHeader } from "./session-header";
import { sessionMenu, type SessionCommand } from "./session-menu";
import { EmptySession } from "./empty-session";
import { SessionEnded } from "./session-ended";
import { SessionItems } from "./session-items";
import { ReorderList } from "./reorder-list";
import { SessionSheet } from "./sheets/session-sheet";
import type { SheetState } from "./sheets/sheet-state";
import { WorkoutSheet } from "./sheets/workout-sheet";
import { UndoToast } from "./undo-toast";
import { useAnnouncer } from "./use-announcer";
import { TimerBanner } from "./timer-banner";
import { useExerciseCatalog } from "./use-exercise-catalog";
import { useReorderMode } from "./use-reorder-mode";
import { useSessionFocus } from "./use-session-focus";
import { useSessionTimer } from "./use-session-timer";
import { useTemplateActions } from "./use-template-actions";
import { useWorkoutSession, type ReadyState } from "./use-workout-session";

const uuid = () => crypto.randomUUID();

/**
 * Le retour de focus d'un dialogue ne fait pas défiler la page (le focus se pose sans défilement,
 * puis le verrou de défilement du dialogue se relâche) : on amène l'élément à l'écran une fois le
 * dialogue refermé. Doux seulement sans `prefers-reduced-motion: reduce`.
 */
function revealAfterClose(element: HTMLElement) {
  const behavior = scrollBehavior();
  window.setTimeout(() => element.scrollIntoView({ block: "center", behavior }), 0);
}

interface WorkoutScreenProps {
  /** Séance de l'historique à ouvrir ; sans identifiant, la séance du jour. */
  workoutId: string | null;
  /**
   * Routine neuve (ADR 0045) : tant qu'aucune séance ne porte `workoutId`, une routine vide s'ouvre
   * sous cet identifiant, enregistrée à son premier changement.
   */
  newTemplate?: boolean;
  /** Injectable pour les tests ; doit rester le même pendant toute la vie de l'écran. */
  repository?: WorkoutRepository;
}

/** Remonte l'écran à zéro quand on démarre une nouvelle séance : le chargement repart du début. */
export function WorkoutScreen({
  workoutId,
  newTemplate = false,
  repository = getWorkoutRepository(),
}: WorkoutScreenProps) {
  const [generation, setGeneration] = useState(0);
  return (
    <WorkoutSession
      key={`${workoutId ?? "jour"}-${newTemplate}-${generation}`}
      workoutId={workoutId}
      newTemplate={newTemplate}
      repository={repository}
      onNewSession={() => setGeneration((value) => value + 1)}
    />
  );
}

/** Charge la séance et les réglages de l'appareil, puis passe la main à la séance prête. */
function WorkoutSession({
  workoutId,
  newTemplate,
  repository,
  onNewSession,
}: Required<WorkoutScreenProps> & { onNewSession: () => void }) {
  const { state, undo, ...commands } = useWorkoutSession({ repository, workoutId, newTemplate });
  // Lus en même temps que la séance, pas après elle : un son coupé dans les réglages ne doit pas sonner
  // parce qu'une série est validée juste après l'affichage.
  const { preferences } = usePreferences();

  if (state.status === "ready") {
    return (
      <ReadyWorkoutSession
        {...commands}
        workout={state.workout}
        undo={state.undo}
        rejected={state.rejected}
        onUndo={undo}
        repository={repository}
        preferences={preferences}
        workoutId={workoutId}
        onNewSession={onNewSession}
      />
    );
  }

  return (
    <>
      <PageHeader
        // Pendant le chargement d'une routine neuve, le bouton qui l'a ouverte.
        title={newTemplate ? NEW_TEMPLATE_LABEL : sessionLabel(workoutId)}
        current={workoutId ? null : undefined}
      />
      <main id="contenu" className="mx-auto w-full max-w-md flex-1 px-4 pb-10">
        {state.status === "loading" && <LoadState status="loading" error="" />}
        {state.status === "not-found" && (
          <p>
            Cette séance n&apos;existe pas sur cet appareil.{" "}
            <Link href="/historique" className="font-semibold text-primary underline">
              Voir l&apos;historique
            </Link>
          </p>
        )}
        {state.status === "error" && (
          <LoadState
            status="error"
            error="Les séances n'ont pas pu être lues sur cet appareil."
            onRetry={onNewSession}
          />
        )}
      </main>
    </>
  );
}

type ReadyWorkoutSessionProps = Pick<ReadyState, "workout" | "undo" | "rejected"> &
  Omit<ReturnType<typeof useWorkoutSession>, "state" | "undo"> & {
    /** Annule le dernier changement annulable. */
    onUndo: () => void;
    repository: WorkoutRepository;
    preferences: Preferences;
    workoutId: string | null;
    onNewSession: () => void;
  };

/**
 * La séance chargée. Montée une fois prête, elle le reste : ses hooks n'ont pas à gérer l'absence de
 * séance (`repository` et l'horloge ne changent pas pendant la vie de l'écran).
 */
function ReadyWorkoutSession({
  workout,
  undo: undoState,
  rejected,
  saveError,
  apply,
  onUndo,
  dismissUndo,
  now,
  repository,
  preferences,
  workoutId,
  onNewSession,
}: ReadyWorkoutSessionProps) {
  const [sheet, setSheet] = useState<SheetState | null>(null);
  /** Mode « série par série » plein écran (#68). */
  const [fullscreen, setFullscreen] = useState(false);
  const isTemplate = Boolean(workout.template);
  const { message: announcement, announce } = useAnnouncer();
  const focus = useSessionFocus({ sheetOpen: sheet !== null });
  const ended = Boolean(workout.endedAt);
  const reorder = useReorderMode({ announce, ended });
  const catalog = useExerciseCatalog({ repository, workout });
  const templates = useTemplateActions({ workout, repository, now });
  const timer = useSessionTimer({ announce, preferences });
  const { runningId } = timer.controls;

  const pageTitle = documentTitle(workout, workoutId);
  useEffect(() => {
    if (!pageTitle) return;
    const previous = document.title;
    document.title = pageTitle;
    return () => {
      document.title = previous;
    };
  }, [pageTitle]);

  const untitled = defaultTitle(isTemplate, workoutId);
  const title = workout.name || untitled;

  const isEmpty = workout.items.length === 0;
  const doneSets = countItemsSets(workout.items, true);
  const exerciseIds = workout.items.filter((item) => item.type === "exercise").map((i) => i.id);

  function open(next: SheetState) {
    focus.rememberOpener();
    setSheet(next);
  }

  function openFromMenu(next: SheetState) {
    focus.rememberMenu();
    setSheet(next);
  }

  function openSaveTemplate() {
    templates.resetSave();
    openFromMenu({ kind: "save-template", defaultName: templates.proposedName });
  }

  /** « Enregistrer comme variante » propose « <routine d'origine> (variante) ». */
  function openSaveVariant() {
    if (!templates.origin) return;
    templates.resetSave();
    openFromMenu({ kind: "save-variant", defaultName: templates.origin.variantName });
  }

  /**
   * La feuille garde la routine telle qu'elle était à l'ouverture : son texte ne change pas si la
   * routine disparaît pendant qu'elle est affichée.
   */
  function openUpdateTemplate() {
    if (!templates.origin) return;
    const { template } = templates.origin;
    templates.resetUpdate();
    openFromMenu({
      kind: "update-template",
      templateId: template.id,
      name: templateName(template),
      before: templateSummary(template),
    });
  }

  function openAddExercise() {
    open({ kind: "add-exercise" });
    catalog.reload();
  }

  function exerciseOf(id: string): ExerciseItem | undefined {
    const item = workout.items.find((candidate) => candidate.id === id);
    return item?.type === "exercise" ? item : undefined;
  }

  /** Arrête le chrono si le changement retire la pause en cours. */
  function stopTimerIfRemoved(next: Workout) {
    if (runningId && !hasRest(next.items, runningId)) timer.stop();
  }

  function deleteExercise(exerciseId: string) {
    const preview = removeExercise(workout, exerciseId, now());
    if (preview.ok) stopTimerIfRemoved(preview.workout);
    focus.moveFocusAfterRemoval({
      next: afterExerciseRemoved(workout.items, exerciseId),
      undo: [`exercise:${exerciseId}`],
    });
    apply((w) => removeExercise(w, exerciseId, now()), "Exercice supprimé");
  }

  function deleteSet(exerciseId: string, setId: string) {
    const sets = exerciseOf(exerciseId)?.sets ?? [];
    focus.moveFocusAfterRemoval({
      next: afterSetRemoved({ id: exerciseId, sets }, setId),
      undo: [`set:${setId}`, `add-set:${exerciseId}`],
    });
    apply((w) => removeSet(w, exerciseId, setId, now()), "Série supprimée");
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

  function undoLast() {
    stopTimerIfRemoved(undoState?.snapshot ?? workout);
    onUndo();
    focus.moveFocusAfterUndo();
  }

  function deleteRest(restId: string) {
    if (runningId === restId) timer.stop();
    focus.moveFocusAfterRemoval({
      next: afterRestRemoved(workout.items, restId),
      undo: [`rest:${restId}`],
    });
    apply((w) => removeRest(w, restId, now()), "Pause supprimée");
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

  /** La série où mène un changement de mode : première non validée, sinon la dernière (#106). */
  const setPositions = flattenSets(
    workout.items.filter((item): item is ExerciseItem => item.type === "exercise"),
  );
  const targetSet = setPositions[firstUnvalidatedSet(setPositions)];

  function announceTarget() {
    if (!targetSet) return;
    announce(
      `Série ${targetSet.rank + 1} de ${targetSet.exercise.exercise.name}, ${
        targetSet.set.done ? "dernière série" : "première non validée"
      }`,
    );
  }

  const menuCommands: Record<SessionCommand, () => void> = {
    reorder: reorder.enter,
    "update-template": openUpdateTemplate,
    "save-variant": openSaveVariant,
    "save-template": openSaveTemplate,
  };
  const menuActions = sessionMenu({
    items: workout.items,
    isTemplate,
    ended,
    reordering: reorder.active,
    hasOrigin: templates.origin !== null,
  }).map(({ command, ...action }) => ({ ...action, onSelect: menuCommands[command] }));

  return (
    <>
      <SessionHeader
        title={title}
        date={workout.date}
        doneSets={doneSets}
        onFinish={ended || isTemplate ? undefined : finish}
        template={
          isTemplate
            ? { exercises: exerciseIds.length, sets: countItemsSets(workout.items) }
            : undefined
        }
        reordering={reorder.active}
        onEdit={() => open({ kind: "edit-session" })}
        menuActions={menuActions}
        back={backLink(isTemplate, workoutId)}
      />
      {runningId !== null && (
        <TimerBanner
          {...timer.controls}
          onStop={() => {
            // Le bandeau disparaît avec le chrono : le focus retourne à la ligne de repos.
            focus.moveFocusTo([`set-rest:${runningId}`, `rest:${runningId}`]);
            timer.controls.onStop();
          }}
        />
      )}
      <main
        id="contenu"
        className={`mx-auto flex w-full max-w-md flex-1 flex-col gap-3 px-4 ${ended ? "pb-10" : "pb-40"}`}
      >
        {saveError && (
          <p role="alert" className="font-semibold text-destructive">
            Les modifications n&apos;ont pas pu être enregistrées sur cet appareil. Exporte tes
            séances depuis l&apos;historique pour ne rien perdre.
          </p>
        )}
        {rejected && (
          <p role="alert" className="font-semibold text-destructive">
            {rejected.some((issue) => issue.code === "workout-ended")
              ? "Cette séance est terminée : reprends-la pour la modifier."
              : "Cette modification n’est pas possible : une pause doit rester entre deux exercices."}
          </p>
        )}
        {ended && (
          <SessionEnded past={Boolean(workoutId)} onResume={resume} onNewSession={onNewSession} />
        )}
        {isEmpty && <EmptySession template={isTemplate} />}
        {!isEmpty && reorder.active && (
          <ReorderList
            items={workout.items}
            announce={announce}
            onMoveExercise={(id, toIndex) => apply((w) => moveExercise(w, id, toIndex, now()))}
            onMoveSet={(exerciseId, setId, toIndex) =>
              apply((w) => moveSet(w, exerciseId, setId, toIndex, now()))
            }
          />
        )}
        {!isEmpty && !reorder.active && (
          <SessionItems
            workout={workout}
            timer={timer}
            onOpen={open}
            onChangeSet={changeSet}
            onDuplicateSet={(exerciseId, setId) =>
              apply((w) => duplicateSet(w, exerciseId, setId, uuid(), now()))
            }
            onDeleteSet={deleteSet}
            onDeleteRest={deleteRest}
          />
        )}
        {!ended && !reorder.active && (
          <p className="text-center text-sm text-muted-foreground">
            Glisse une série vers la gauche, ou touche « Supprimer », pour la retirer.
          </p>
        )}
        {reorder.active && (
          <p className="text-center text-sm text-muted-foreground">
            Glisse la poignée, ou touche les flèches, pour déplacer un exercice. « Séries » déplie
            celles d&apos;un exercice. Les pauses gardent leur place.
          </p>
        )}
      </main>
      {!ended && reorder.active && <ReorderBar onDone={reorder.leave} />}
      {!ended && !reorder.active && (
        <BottomBar
          onAddExercise={openAddExercise}
          onAddRest={() => open({ kind: "rest", restId: null })}
          onFullscreen={
            !isTemplate && setPositions.length > 0 ? () => setFullscreen(true) : undefined
          }
        />
      )}
      <UndoToast undo={undoState} onUndo={undoLast} onDismiss={dismissUndo} />
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <FullscreenSession
        open={fullscreen}
        announcement={announcement}
        onClose={() => {
          setFullscreen(false);
          announceTarget();
        }}
        getReturnFocus={() => {
          // En sortant, on amène à la première série non validée (sinon la dernière) : son bouton
          // « Valider » prend le focus et la page défile jusqu'à elle ; à défaut, le bouton d'ouverture.
          const target = findFocusTarget([
            ...(targetSet ? [`validate:${targetSet.set.id}`] : []),
            "fullscreen",
          ]);
          if (target) revealAfterClose(target);
          return target;
        }}
        items={workout.items}
        onChangeSet={changeSet}
        timer={timer.controls}
      />
      <WorkoutSheet
        open={sheet !== null}
        onClose={() => setSheet(null)}
        getReturnFocus={focus.getReturnFocus}
      >
        {sheet && (
          <SessionSheet
            sheet={sheet}
            session={{ workout, apply, now }}
            untitled={untitled}
            catalog={catalog}
            templates={templates}
            announce={announce}
            onOpen={open}
            onClose={() => setSheet(null)}
            onAddExercise={openAddExercise}
            onDeleteExercise={deleteExercise}
          />
        )}
      </WorkoutSheet>
    </>
  );
}

/** Coque affichée avant le premier rendu client : un titre, le menu et un repère principal dès le HTML. */
export function WorkoutScreenFallback() {
  return (
    <>
      <PageHeader title={NAV_ITEMS.session.label} />
      <main id="contenu" className="mx-auto w-full max-w-md flex-1 px-4 pb-10">
        <LoadState status="loading" error="" />
      </main>
    </>
  );
}
