"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Preferences } from "@/domain/preferences";
import { countItemsSets } from "@/domain/set-count";
import type { WorkoutRepository } from "@/lib/repositories/workout-repository";
import { templateName } from "@/features/templates/template-name";
import { templateSummary } from "@/features/templates/template-preview";
import { BottomBar, ReorderBar } from "./bottom-bar";
import { FullscreenSession } from "./fullscreen-session";
import { backLink, documentTitle, sessionFallbackTitle } from "./session-heading";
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
import { useFullscreenSession } from "./use-fullscreen-session";
import { useReorderMode } from "./use-reorder-mode";
import { useSessionCommands } from "./use-session-commands";
import { useSessionFocus } from "./use-session-focus";
import { useSessionTimer, type EndedRest } from "./use-session-timer";
import { useTemplateActions } from "./use-template-actions";
import type { ReadyState, useWorkoutSession } from "./use-workout-session";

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
export function ReadyWorkoutSession({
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
  const isTemplate = Boolean(workout.template);
  const { message: announcement, announce } = useAnnouncer();
  const focus = useSessionFocus({ sheetOpen: sheet !== null });
  const ended = Boolean(workout.endedAt);
  const reorder = useReorderMode({ announce, ended });
  const catalog = useExerciseCatalog({ repository, workout });
  const templates = useTemplateActions({ workout, repository, now });
  const banner = useRef<HTMLElement>(null);
  const fullscreenBanner = useRef<HTMLElement>(null);
  const [endedRest, setEndedRest] = useState<EndedRest | null>(null);
  const [endedInFullscreen, setEndedInFullscreen] = useState<EndedRest | null>(null);
  const timer = useSessionTimer({
    announce,
    preferences,
    onFinish: (id) => {
      const focused = document.activeElement;
      if (!focused) return;
      // Au doigt, « Pause » garde le focus sans le montrer, et l'écran a pu défiler depuis : la page ne
      // doit pas revenir d'elle-même à la ligne de repos.
      const rest = { id, preventScroll: !focused.matches(":focus-visible") };
      if (banner.current?.contains(focused)) setEndedRest(rest);
      if (fullscreenBanner.current?.contains(focused)) setEndedInFullscreen(rest);
    },
  });
  const fullscreen = useFullscreenSession({ items: workout.items, announce });
  const commands = useSessionCommands({
    session: { workout, undo: undoState, apply, onUndo, now },
    focus,
    timer,
    announce,
  });
  const { runningId } = timer.controls;

  /**
   * Le bandeau disparaît avec le chrono : le focus va à la ligne de repos. Le mode « Réorganiser » ne
   * l'affiche pas : il va alors à la barre du bas.
   */
  function focusRest(id: string, options?: { preventScroll: boolean }) {
    focus.moveFocusTo([`set-rest:${id}`, `rest:${id}`, "reorder-done"], options);
  }

  // Après le rendu, et non dès `onFinish` : la pause entre exercices est désactivée tant que son
  // chrono court, elle ne pourrait pas encore recevoir le focus.
  const focusEndedRest = useEffectEvent((rest: EndedRest) => focusRest(rest.id, rest));
  useEffect(() => {
    if (endedRest) focusEndedRest(endedRest);
  }, [endedRest]);

  const pageTitle = documentTitle(workout, workoutId);
  useEffect(() => {
    if (!pageTitle) return;
    const previous = document.title;
    document.title = pageTitle;
    return () => {
      document.title = previous;
    };
  }, [pageTitle]);

  const fallbackTitle = sessionFallbackTitle(isTemplate, workoutId);
  const title = workout.name || fallbackTitle;

  const isEmpty = workout.items.length === 0;
  const doneSets = countItemsSets(workout.items, true);
  const exerciseCount = workout.items.filter((item) => item.type === "exercise").length;

  function openSheet(next: SheetState) {
    focus.rememberOpener();
    setSheet(next);
  }

  function openSheetFromMenu(next: SheetState) {
    focus.rememberMenu();
    setSheet(next);
  }

  function openSaveTemplate() {
    templates.resetSave();
    openSheetFromMenu({ kind: "save-template", defaultName: templates.proposedName });
  }

  /** « Enregistrer comme variante » propose « <routine d'origine> (variante) ». */
  function openSaveVariant() {
    if (!templates.origin) return;
    templates.resetSave();
    openSheetFromMenu({ kind: "save-variant", defaultName: templates.origin.variantName });
  }

  /**
   * La feuille garde la routine telle qu'elle était à l'ouverture : son texte ne change pas si la
   * routine disparaît pendant qu'elle est affichée.
   */
  function openUpdateTemplate() {
    if (!templates.origin) return;
    const { template } = templates.origin;
    templates.resetUpdate();
    openSheetFromMenu({
      kind: "update-template",
      templateId: template.id,
      name: templateName(template),
      before: templateSummary(template),
    });
  }

  function openAddExercise() {
    openSheet({ kind: "add-exercise" });
    catalog.reload();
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
        onFinish={ended || isTemplate ? undefined : commands.finish}
        template={
          isTemplate ? { exercises: exerciseCount, sets: countItemsSets(workout.items) } : undefined
        }
        reordering={reorder.active}
        onEdit={() => openSheet({ kind: "edit-session" })}
        menuActions={menuActions}
        back={backLink(isTemplate, workoutId)}
      />
      {runningId !== null && (
        <TimerBanner
          ref={banner}
          {...timer.controls}
          onStop={() => {
            focusRest(runningId);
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
          <SessionEnded
            past={Boolean(workoutId)}
            onResume={commands.resume}
            onNewSession={onNewSession}
          />
        )}
        {isEmpty && <EmptySession template={isTemplate} />}
        {!isEmpty && reorder.active && (
          <ReorderList
            items={workout.items}
            announce={announce}
            onMoveExercise={commands.moveExercise}
            onMoveSet={commands.moveSet}
          />
        )}
        {!isEmpty && !reorder.active && (
          <SessionItems
            workout={workout}
            timer={timer}
            onOpen={openSheet}
            onChangeSet={commands.changeSet}
            onDuplicateSet={commands.duplicateSet}
            onDeleteSet={commands.deleteSet}
            onDeleteRest={commands.deleteRest}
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
          onAddRest={() => openSheet({ kind: "rest", restId: null })}
          onFullscreen={!isTemplate && fullscreen.available ? fullscreen.enter : undefined}
        />
      )}
      <UndoToast undo={undoState} onUndo={commands.undoLast} onDismiss={dismissUndo} />
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <FullscreenSession
        open={fullscreen.open}
        announcement={announcement}
        onClose={fullscreen.leave}
        getReturnFocus={fullscreen.getReturnFocus}
        items={workout.items}
        onChangeSet={commands.changeSet}
        timer={timer.controls}
        bannerRef={fullscreenBanner}
        endedRest={endedInFullscreen}
      />
      <WorkoutSheet
        open={sheet !== null}
        onClose={() => setSheet(null)}
        getReturnFocus={focus.getReturnFocus}
      >
        {sheet && (
          <SessionSheet
            sheet={sheet}
            session={{ workout, apply: commands.apply, now }}
            fallbackTitle={fallbackTitle}
            catalog={catalog}
            templates={templates}
            announce={announce}
            onOpen={openSheet}
            onClose={() => setSheet(null)}
            onAddExercise={openAddExercise}
            onDeleteExercise={commands.deleteExercise}
          />
        )}
      </WorkoutSheet>
    </>
  );
}
