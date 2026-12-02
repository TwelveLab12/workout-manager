"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { addVariant, type VariantToAdd } from "@/domain/add-variant";
import { editExercise, isDoubled } from "@/domain/edit-exercise";
import {
  addExercise,
  addSetWith,
  createExercise,
  createRest,
  createSet,
  duplicateSet,
  finishWorkout,
  createTemplate,
  insertRestAfter,
  moveExercise,
  moveSet,
  removeExercise,
  removeRest,
  removeSet,
  reopenWorkout,
  updateRestDuration,
  updateSet,
  updateTemplateFromWorkout,
  updateWorkoutInfo,
} from "@/domain/operations";
import {
  APP_DEFAULTS,
  resolveDefaults,
  seedExercise,
  type ExerciseDefaults,
  type ExerciseVariant,
} from "@/domain/exercise-library";
import { DEFAULT_EQUIPMENT } from "@/domain/equipment";
import type { Preferences } from "@/domain/preferences";
import { restSlots } from "@/domain/rest-slots";
import { countItemsSets } from "@/domain/set-count";
import { DEFAULT_SET_REST_SEC, hasRest, restToStart } from "@/domain/set-rest";
import type { ExerciseItem, ExerciseRef, Workout, WorkoutSet } from "@/domain/workout";
import { focusWhenReady, byFocusKey } from "@/lib/focus";
import { formatClock } from "@/lib/format";
import { scrollBehavior } from "@/lib/motion";
import { scheduleAlarm, cancelAlarm } from "@/lib/audio/rest-alarm";
import {
  listLibrary,
  loadEquipment,
  loadGlobalDefaults,
} from "@/lib/exercise-library/exercise-library-store";
import {
  getWorkoutDatabase,
  getWorkoutRepository,
} from "@/lib/repositories/get-workout-repository";
import type { WorkoutRepository } from "@/lib/repositories/workout-repository";
import { usePreferences } from "@/features/preferences/use-preferences";
import { LoadState } from "@/components/load-state";
import { NAV_ITEMS } from "@/features/navigation/nav-items";
import { PageHeader } from "@/features/navigation/page-header";
import { NEW_TEMPLATE_LABEL } from "@/features/templates/new-template";
import {
  nextTemplateName,
  nextVariantName,
  templateName,
  UNNAMED_TEMPLATE,
} from "@/features/templates/template-name";
import { templateSummary } from "@/features/templates/template-preview";
import { BottomBar, ReorderBar } from "./bottom-bar";
import { ExerciseCard } from "./exercise-card";
import { afterExerciseRemoved, afterRestRemoved, afterSetRemoved } from "./focus-targets";
import { firstUnvalidatedSet, flattenSets, FullscreenSession } from "./fullscreen-session";
import {
  buildCatalog,
  mergeCatalog,
  splitEntry,
  type CatalogEntry,
  type PickOptions,
} from "./exercise-catalog";
import { RestRow } from "./rest-row";
import { backLink, defaultTitle, documentTitle, sessionLabel } from "./session-heading";
import { SessionHeader } from "./session-header";
import { sessionMenu, type SessionCommand } from "./session-menu";
import { ReorderList } from "./reorder-list";
import { AddExercise } from "./sheets/add-exercise";
import { ExerciseForm } from "./sheets/exercise-form";
import { RestForm } from "./sheets/rest-form";
import { SetVariantForm } from "./sheets/set-variant-form";
import { SessionInfoForm } from "./sheets/session-info-form";
import { TemplateForm } from "./sheets/template-form";
import { UpdateTemplateForm, type UpdateTemplateFailure } from "./sheets/update-template-form";
import { WorkoutSheet } from "./sheets/workout-sheet";
import { UndoToast } from "./undo-toast";
import { useAnnouncer } from "./use-announcer";
import { TimerBanner } from "./timer-banner";
import { useRestTimer } from "./use-rest-timer";
import { useWakeLock } from "./use-wake-lock";
import { useWorkoutSession, type ReadyState } from "./use-workout-session";

type SheetState =
  | { kind: "add-set"; exerciseId: string }
  | { kind: "set-rest"; exerciseId: string; setId: string }
  | { kind: "set-variant"; exerciseId: string; setId: string }
  | { kind: "edit-exercise"; exerciseId: string }
  | { kind: "add-exercise" }
  /** Création, ou variante d'un exercice du catalogue (`variantOf`) avec ses réglages préremplis. */
  | {
      kind: "new-exercise";
      initial: ExerciseRef;
      variantOf?: boolean;
      doubled?: boolean;
      firstSet?: Partial<WorkoutSet>;
    }
  | { kind: "rest"; restId: string | null }
  | { kind: "edit-session" }
  /** `defaultName` : nom proposé, le libellé de la séance ou celui d'une routine neuve. */
  | { kind: "save-template"; defaultName: string }
  /** Variante de la routine d'origine (ADR 0047) : `defaultName`, « <routine> (variante) ». */
  | { kind: "save-variant"; defaultName: string }
  /**
   * Mise à jour de la routine d'origine depuis la séance (ADR 0047) : la routine telle qu'elle était
   * à l'ouverture (identifiant, nom affiché, résumé).
   */
  | { kind: "update-template"; templateId: string; name: string; before: string };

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

function scrollToEnd() {
  const behavior = scrollBehavior();
  requestAnimationFrame(() => window.scrollTo({ top: document.body.scrollHeight, behavior }));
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
  /** Mode « Réorganiser » : cartes compactes, déplacement au glissement ou par Monter / Descendre. */
  const [reordering, setReordering] = useState(false);
  /** Enregistrement comme modèle : nom du modèle créé (`null` avant) et échec d'écriture. */
  const [savedTemplate, setSavedTemplate] = useState<string | null>(null);
  const [templateFailed, setTemplateFailed] = useState(false);
  /** Mise à jour de la routine d'origine (ADR 0047) : son nom une fois faite (`null` avant), échec. */
  const [updatedTemplate, setUpdatedTemplate] = useState<string | null>(null);
  const [updateFailure, setUpdateFailure] = useState<UpdateTemplateFailure | null>(null);
  /** Relectures de la routine d'origine demandées, quand elle a disparu sous la feuille. */
  const [originReads, setOriginReads] = useState(0);
  /**
   * Nom proposé par « Enregistrer comme routine » à une séance sans libellé : « Routine N », comme
   * « Nouvelle routine » (ADR 0045). Il dépend des routines enregistrées, donc d'une lecture : elle
   * est faite d'avance, pour que la feuille s'ouvre dans l'appui qui ferme le menu. Une attente
   * laisserait le focus sur le bouton du menu, démonté à la fin de sa fermeture (WCAG 2.4.3). Relu
   * après chaque enregistrement ; vide tant que la lecture n'a pas abouti (champ vide, comme avant).
   */
  const [suggestedTemplateName, setSuggestedTemplateName] = useState("");
  /**
   * Routine d'origine d'une séance démarrée depuis elle (ADR 0047), lue d'avance avec le nom proposé
   * à une variante, pour la même raison. `null` tant que la lecture n'a pas abouti, ou quand la
   * routine est supprimée ou pas encore arrivée sur cet appareil : la séance propose alors
   * « Enregistrer comme routine », comme une séance libre.
   */
  const [origin, setOrigin] = useState<{ template: Workout; variantName: string } | null>(null);
  const isTemplate = Boolean(workout.template);
  const needsTemplateName = !isTemplate && !workout.name;
  const originId = isTemplate ? undefined : workout.templateId;
  useEffect(() => {
    if (!needsTemplateName && originId === undefined) return;
    let cancelled = false;
    repository.list().then(
      (workouts) => {
        if (cancelled) return;
        setSuggestedTemplateName(nextTemplateName(workouts));
        const template = workouts.find((w) => w.template && w.id === originId);
        setOrigin(template ? { template, variantName: nextVariantName(template, workouts) } : null);
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [needsTemplateName, originId, repository, savedTemplate, updatedTemplate, originReads]);
  const [catalog, setCatalog] = useState<CatalogEntry[] | null>(null);
  /** Réglages globaux des exercices, lus à l'ouverture de « Ajouter un exercice » (ADR 0032). */
  /** Matériel de l'utilisateur, proposé dans le formulaire d'exercice (ADR 0033). */
  const [equipment, setEquipment] = useState<readonly string[]>(DEFAULT_EQUIPMENT);
  const [globalDefaults, setGlobalDefaults] = useState<ExerciseDefaults>(APP_DEFAULTS);
  const { message: announcement, announce } = useAnnouncer();
  const returnFocus = useRef<HTMLElement | null>(null);
  const ended = Boolean(workout.endedAt);
  // Terminer la séance sort du mode : une séance terminée n'est plus déplaçable.
  const reorderActive = reordering && !ended;
  // Échap quitte le mode, sauf pendant un glissement au clavier (où il l'annule) ou sous un dialogue.
  useEffect(() => {
    if (!reorderActive) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [data-focus^="move:"][aria-pressed="true"]')) {
        return;
      }
      setReordering(false);
      announce("Réorganisation terminée");
      focusWhenReady(byFocusKey("app-menu"));
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [reorderActive, announce]);

  /** Repères (`data-focus`) où poser le focus après une suppression, du plus au moins précis. */
  const pendingFocus = useRef<string[] | null>(null);
  const undoFocus = useRef<string[]>([]);
  // Le son vient de l'alerte programmée au départ du repos (il sonne écran verrouillé) ; ici, seuls
  // l'annonce et la vibration, pour quand l'application est au premier plan.
  const timer = useRestTimer(
    () => {
      announce("Repos terminé");
      navigator.vibrate?.([200, 100, 200]);
    },
    {
      schedule: (seconds) => {
        if (preferences.soundEnabled) scheduleAlarm(seconds, preferences.ringtone);
      },
      cancel: cancelAlarm,
    },
  );
  useWakeLock(preferences.keepScreenAwake && timer.runningId !== null && !timer.paused);

  // Le matériel est facultatif : s'il est illisible, tout le matériel d'origine reste proposé.
  useEffect(() => {
    let cancelled = false;
    loadEquipment(getWorkoutDatabase()).then(
      (mine) => !cancelled && setEquipment(mine),
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, []);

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

  const doneSets = countItemsSets(workout.items, true);
  const exerciseIds = workout.items.filter((item) => item.type === "exercise").map((i) => i.id);

  function open(next: SheetState) {
    if (sheet === null) {
      returnFocus.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    setSheet(next);
  }

  /** Le menu se ferme en rendant le focus à son bouton : la feuille ouverte depuis lui le reprend aussi. */
  function openFromMenu(next: SheetState) {
    returnFocus.current = document.querySelector<HTMLElement>('[data-focus="app-menu"]');
    setSheet(next);
  }

  /** « Enregistrer comme routine » propose le libellé de la séance, sinon « Routine N » (lu d'avance). */
  function openSaveTemplate() {
    setSavedTemplate(null);
    setTemplateFailed(false);
    openFromMenu({ kind: "save-template", defaultName: workout.name || suggestedTemplateName });
  }

  /** « Enregistrer comme variante » propose « <routine d'origine> (variante) » (lu d'avance). */
  function openSaveVariant() {
    if (!origin) return;
    setSavedTemplate(null);
    setTemplateFailed(false);
    openFromMenu({ kind: "save-variant", defaultName: origin.variantName });
  }

  /**
   * La feuille garde la routine telle qu'elle était à l'ouverture : son texte ne change pas si la
   * routine disparaît pendant qu'elle est affichée.
   */
  function openUpdateTemplate() {
    if (!origin) return;
    setUpdatedTemplate(null);
    setUpdateFailure(null);
    openFromMenu({
      kind: "update-template",
      templateId: origin.template.id,
      name: templateName(origin.template),
      before: templateSummary(origin.template),
    });
  }

  const findFocusTarget = (selectors: string[]): HTMLElement | null => {
    for (const selector of selectors) {
      const element = document.querySelector<HTMLElement>(`[data-focus="${selector}"]`);
      if (element && !(element instanceof HTMLButtonElement && element.disabled)) return element;
    }
    return null;
  };

  /**
   * Après une suppression, l'élément qui avait le focus quitte la page : on le pose sur le voisin.
   * Si une feuille est ouverte, c'est elle qui le fait en se refermant (voir `getReturnFocus`).
   */
  function moveFocusTo(requested: string[]) {
    // « + Exercice » est toujours là : dernier recours quand plus aucun voisin n'existe.
    const selectors = [...requested, "add-exercise"];
    pendingFocus.current = selectors;
    if (sheet === null) {
      requestAnimationFrame(() => {
        pendingFocus.current = null;
        findFocusTarget(selectors)?.focus();
      });
    }
  }

  function getReturnFocus(): HTMLElement | null {
    const selectors = pendingFocus.current;
    pendingFocus.current = null;
    return (selectors && findFocusTarget(selectors)) || returnFocus.current;
  }

  function openAddExercise() {
    setCatalog(null);
    open({ kind: "add-exercise" });
    const database = getWorkoutDatabase();
    // La bibliothèque et les réglages sont facultatifs : s'ils sont illisibles, l'historique suffit.
    Promise.all([
      repository.list(),
      listLibrary(database).catch(() => []),
      loadGlobalDefaults(database).catch(() => APP_DEFAULTS),
      loadEquipment(database).catch(() => [...DEFAULT_EQUIPMENT]),
    ]).then(
      ([workouts, library, defaults, mine]) => {
        setGlobalDefaults(defaults);
        setEquipment(mine);
        setCatalog(
          mergeCatalog(
            library,
            buildCatalog([...workouts.filter((w) => w.id !== workout.id), workout]),
          ),
        );
      },
      () => setCatalog([]),
    );
  }

  function exerciseOf(id: string): ExerciseItem | undefined {
    const item = workout.items.find((candidate) => candidate.id === id);
    return item?.type === "exercise" ? item : undefined;
  }

  /** Arrête le chrono si le changement retire la pause en cours. */
  function stopTimerIfRemoved(next: Workout) {
    if (timer.runningId && !hasRest(next.items, timer.runningId)) timer.stop();
  }

  /** La fiche et la première série d'un exercice du catalogue, réglages par défaut appliqués. */
  function seeded(exercise: ExerciseRef, options?: Partial<PickOptions>) {
    return seedExercise(
      exercise,
      resolveDefaults(globalDefaults, options?.defaults),
      options?.doubled,
    );
  }

  function pickExercise(exercise: ExerciseRef, options: PickOptions) {
    const { exercise: ref, firstSet } = seeded(exercise, options);
    pushExercise(ref, firstSet);
  }

  /**
   * Ajoute une variante de la bibliothèque comme série de son exercice : à la séance si l'exercice
   * y est déjà, sinon l'exercice est ajouté avec cette série. La feuille reste ouverte pour enchaîner
   * les variantes (ADR 0034).
   */
  function pickVariant(entry: CatalogEntry, variant: ExerciseVariant) {
    const { exercise, options } = splitEntry(entry);
    const toAdd: VariantToAdd = {
      exercise,
      variant,
      defaults: resolveDefaults(globalDefaults, options.defaults),
      doubled: options.doubled,
      setId: uuid(),
      itemId: uuid(),
    };
    const at = now();
    apply((w) => addVariant(w, toAdd, at), "Variante ajoutée");
    announce(`${variant.name} ajoutée à ${exercise.name}`);
  }

  function pushExercise(exercise: ExerciseRef, firstSet: Partial<WorkoutSet>, doubled?: boolean) {
    const at = now();
    // Calculé ici, pas en valeur par défaut du paramètre : React Compiler renoncerait à tout le composant.
    const multiplier = (doubled ?? firstSet.multiplier === 2) ? 2 : 1;
    const sets = [createSet(uuid(), { ...firstSet, multiplier })];
    const item = createExercise({ id: uuid(), now: at, exercise, sets });
    apply((w) => addExercise(w, item, at), "Exercice ajouté");
    setSheet(null);
    scrollToEnd();
  }

  function deleteExercise(exerciseId: string) {
    const preview = removeExercise(workout, exerciseId, now());
    if (preview.ok) stopTimerIfRemoved(preview.workout);
    undoFocus.current = [`exercise:${exerciseId}`];
    moveFocusTo(afterExerciseRemoved(workout.items, exerciseId));
    apply((w) => removeExercise(w, exerciseId, now()), "Exercice supprimé");
  }

  function deleteSet(exerciseId: string, setId: string) {
    const sets = exerciseOf(exerciseId)?.sets ?? [];
    undoFocus.current = [`set:${setId}`, `add-set:${exerciseId}`];
    moveFocusTo(afterSetRemoved({ id: exerciseId, sets }, setId));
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
    const target = restToStart(workout.items, exercise, setId);
    if (patch.done === true) {
      if (target && timer.startIfIdle(target.id, target.seconds)) {
        announce(`Pause de ${formatClock(target.seconds)} lancée`);
      }
    } else if (patch.done === false && target && timer.runningId === target.id) {
      timer.stop();
    }
  }

  function undoLast() {
    stopTimerIfRemoved(undoState?.snapshot ?? workout);
    const restored = undoFocus.current;
    onUndo();
    moveFocusTo(restored);
  }

  function deleteRest(restId: string) {
    if (timer.runningId === restId) timer.stop();
    undoFocus.current = [`rest:${restId}`];
    moveFocusTo(afterRestRemoved(workout.items, restId));
    apply((w) => removeRest(w, restId, now()), "Pause supprimée");
  }

  /** Le bouton « Terminer » (ou « Reprendre ») disparaît : le focus passe à l'état qui le remplace. */
  function finish() {
    timer.stop();
    apply((w) => finishWorkout(w, now()));
    moveFocusTo(["session-ended"]);
  }

  function resume() {
    apply((w) => reopenWorkout(w, now()));
    announce("Séance reprise");
    moveFocusTo(["finish"]);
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

  /** Enregistre la structure de la séance comme modèle (ADR 0027), sans toucher à la séance. */
  function saveAsTemplate(name: string) {
    // L'alerte se vide d'abord : un même échec répété est annoncé de nouveau (WCAG 4.1.3).
    setTemplateFailed(false);
    const template = createTemplate({
      workout,
      id: uuid(),
      name,
      now: now(),
      uuid,
    });
    repository.save(template).then(
      () => {
        setTemplateFailed(false);
        setSavedTemplate(template.name ?? "");
      },
      () => setTemplateFailed(true),
    );
  }

  /**
   * Remplace la structure de la routine d'origine par celle de la séance (ADR 0047). La routine est
   * relue juste avant : un renommage arrivé par la synchro depuis la lecture d'avance n'est pas
   * écrasé. Supprimée entre-temps, elle n'est pas recréée : l'échec le dit, et la routine d'origine
   * est relue pour que le menu propose « Enregistrer comme routine ».
   */
  function updateOriginTemplate(templateId: string) {
    // L'alerte se vide d'abord : un même échec répété est annoncé de nouveau (WCAG 4.1.3).
    setUpdateFailure(null);
    repository.get(templateId).then(
      (current) => {
        if (!current?.template) {
          setUpdateFailure("missing");
          setOriginReads((n) => n + 1);
          return;
        }
        const updated = updateTemplateFromWorkout({
          template: current,
          workout,
          now: now(),
          uuid,
        });
        return repository.save(updated).then(
          () => setUpdatedTemplate(templateName(updated)),
          () => setUpdateFailure("write"),
        );
      },
      () => setUpdateFailure("write"),
    );
  }

  function toggleReorder(next: boolean) {
    setReordering(next);
    announce(next ? "Réorganisation : mode activé" : "Réorganisation terminée");
    // Le mode s'ouvre depuis le menu et se ferme par la barre du bas, qui disparaît avec lui : le
    // focus va à « Terminer la réorganisation » à l'entrée, au menu à la sortie.
    focusWhenReady(byFocusKey(next ? "reorder-done" : "app-menu"));
  }

  function renderSheet() {
    if (!sheet) return null;
    switch (sheet.kind) {
      case "add-set": {
        const exercise = exerciseOf(sheet.exerciseId);
        if (!exercise) return null;
        const last = exercise.sets.at(-1);
        return (
          <SetVariantForm
            mode="add"
            setNumber={exercise.sets.length + 1}
            set={last ?? createSet("modele")}
            exercise={exercise.exercise}
            canChain={exercise.sets.length > 0}
            onSubmit={({ chained, ...values }) => {
              const { reps, weight, label, cablePositions } = values;
              apply(
                (w) =>
                  addSetWith(
                    w,
                    exercise.id,
                    uuid(),
                    {
                      reps,
                      weight,
                      unit: last?.unit ?? "kg",
                      multiplier: last?.multiplier ?? 1,
                      label,
                      cablePositions,
                    },
                    chained,
                    now(),
                  ),
                "Série ajoutée",
              );
              setSheet(null);
            }}
          />
        );
      }
      case "set-rest": {
        const exercise = exerciseOf(sheet.exerciseId);
        const index = exercise?.sets.findIndex((set) => set.id === sheet.setId) ?? -1;
        const set = exercise?.sets[index];
        if (!exercise || !set) return null;
        const patch = (restSec: number | undefined) => {
          apply((w) => updateSet(w, exercise.id, set.id, { restSec }, now()), "Pause modifiée");
          setSheet(null);
        };
        return (
          <RestForm
            mode={{
              kind: "set",
              durationSec: set.restSec || exercise.exercise.restSec || DEFAULT_SET_REST_SEC,
              setNumber: index + 1,
              overridden: set.restSec !== undefined,
            }}
            onAddExercise={openAddExercise}
            onSubmit={({ durationSec }) => patch(durationSec)}
            onReset={() => patch(undefined)}
          />
        );
      }
      case "set-variant": {
        const exercise = exerciseOf(sheet.exerciseId);
        const index = exercise?.sets.findIndex((set) => set.id === sheet.setId) ?? -1;
        const set = exercise?.sets[index];
        if (!exercise || !set) return null;
        return (
          <SetVariantForm
            mode="edit"
            setNumber={index + 1}
            set={set}
            exercise={exercise.exercise}
            canChain={index < exercise.sets.length - 1}
            onSubmit={({ label, cablePositions, chained }) => {
              const restSec = chained ? 0 : set.restSec ? set.restSec : undefined;
              apply(
                (w) => updateSet(w, exercise.id, set.id, { label, cablePositions, restSec }, now()),
                "Série modifiée",
              );
              setSheet(null);
            }}
          />
        );
      }
      case "edit-exercise": {
        const exercise = exerciseOf(sheet.exerciseId);
        if (!exercise) return null;
        return (
          <ExerciseForm
            title="Modifier l'exercice"
            submitLabel="Enregistrer"
            initial={exercise.exercise}
            equipment={equipment}
            doubled={isDoubled(exercise)}
            onSubmit={(next, { doubled }) => {
              apply(
                (w) => editExercise(w, exercise.id, { exercise: next, doubled }, now()),
                "Exercice modifié",
              );
              setSheet(null);
            }}
            onDelete={() => {
              setSheet(null);
              deleteExercise(exercise.id);
            }}
          />
        );
      }
      case "add-exercise":
        return (
          <AddExercise
            catalog={catalog}
            onPick={pickExercise}
            onPickVariant={pickVariant}
            onCreate={(name) => {
              const { exercise, doubled, firstSet } = seeded({ name });
              open({ kind: "new-exercise", initial: exercise, doubled, firstSet });
            }}
            onCustomize={(entry, options) => {
              const { exercise, doubled, firstSet } = seeded(entry, options);
              open({ kind: "new-exercise", initial: exercise, variantOf: true, doubled, firstSet });
            }}
          />
        );
      case "new-exercise":
        return (
          <ExerciseForm
            title={sheet.variantOf ? "Ajouter avec d'autres réglages" : "Nouvel exercice"}
            submitLabel={isTemplate ? "Ajouter à la routine" : "Ajouter à la séance"}
            initial={sheet.initial}
            equipment={equipment}
            doubled={sheet.doubled}
            onSubmit={(exercise, { doubled }) =>
              pushExercise(exercise, sheet.firstSet ?? {}, doubled)
            }
          />
        );
      case "rest": {
        const rest = sheet.restId ? workout.items.find((item) => item.id === sheet.restId) : null;
        if (sheet.restId && rest?.type !== "rest") return null;
        return (
          <RestForm
            mode={
              rest?.type === "rest"
                ? { kind: "edit", durationSec: rest.durationSec }
                : { kind: "add", slots: restSlots(workout.items) }
            }
            onAddExercise={openAddExercise}
            onSubmit={({ durationSec, afterId }) => {
              if (rest?.type === "rest") {
                apply((w) => updateRestDuration(w, rest.id, durationSec, now()), "Pause modifiée");
              } else if (afterId) {
                const at = now();
                const item = createRest({ id: uuid(), now: at, durationSec });
                apply((w) => insertRestAfter(w, afterId, item, at), "Pause ajoutée");
              }
              setSheet(null);
            }}
          />
        );
      }
      case "edit-session":
        return (
          <SessionInfoForm
            name={workout.name ?? ""}
            date={workout.date}
            defaultName={untitled}
            title={isTemplate ? "Renommer la routine" : undefined}
            nameLabel={isTemplate ? "Nom de la routine" : undefined}
            showDate={!isTemplate}
            onSubmit={(info) => {
              apply(
                (w) => updateWorkoutInfo(w, info, now()),
                isTemplate ? "Routine modifiée" : "Séance modifiée",
              );
              setSheet(null);
            }}
          />
        );
      case "save-template":
        return (
          <TemplateForm
            defaultName={sheet.defaultName}
            savedName={savedTemplate}
            failed={templateFailed}
            onSubmit={saveAsTemplate}
          />
        );
      case "save-variant":
        return (
          <TemplateForm
            defaultName={sheet.defaultName}
            savedName={savedTemplate}
            failed={templateFailed}
            variantOf={origin ? templateName(origin.template) : UNNAMED_TEMPLATE}
            onSubmit={saveAsTemplate}
          />
        );
      case "update-template":
        return (
          <UpdateTemplateForm
            name={updatedTemplate ?? sheet.name}
            before={sheet.before}
            after={templateSummary(workout)}
            updated={updatedTemplate !== null}
            failure={updateFailure}
            onConfirm={() => updateOriginTemplate(sheet.templateId)}
          />
        );
    }
  }

  const menuCommands: Record<SessionCommand, () => void> = {
    reorder: () => toggleReorder(true),
    "update-template": openUpdateTemplate,
    "save-variant": openSaveVariant,
    "save-template": openSaveTemplate,
  };
  const menuActions = sessionMenu({
    items: workout.items,
    isTemplate,
    ended,
    reordering: reorderActive,
    hasOrigin: origin !== null,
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
        reordering={reorderActive}
        onEdit={() => open({ kind: "edit-session" })}
        menuActions={menuActions}
        back={backLink(isTemplate, workoutId)}
      />
      {timer.runningId !== null && (
        <TimerBanner
          remaining={timer.remaining}
          paused={timer.paused}
          onPause={() => {
            timer.pause();
            announce("Repos en pause");
          }}
          onResume={() => {
            timer.resume();
            announce("Repos repris");
          }}
          onStop={() => {
            // Le bandeau disparaît avec le chrono : le focus retourne à la ligne de repos.
            moveFocusTo([`set-rest:${timer.runningId}`, `rest:${timer.runningId}`]);
            timer.stop();
            announce("Repos arrêté");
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
          <section
            aria-label="Séance terminée"
            tabIndex={-1}
            data-focus="session-ended"
            className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3.5 outline-none focus-visible:border-ring focus-visible:ring-2"
          >
            <p className="font-heading text-xl font-bold">Séance terminée</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={resume}
                className="h-12 rounded-xl border border-border bg-card font-semibold hover:bg-secondary"
              >
                Reprendre
              </button>
              {workoutId ? (
                <Link
                  href="/historique"
                  className="inline-flex h-12 items-center justify-center rounded-xl bg-primary font-semibold text-primary-foreground"
                >
                  Historique
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={onNewSession}
                  className="h-12 rounded-xl bg-primary font-semibold text-primary-foreground"
                >
                  Nouvelle séance
                </button>
              )}
            </div>
            {!workoutId && (
              <Link href="/historique" className="font-semibold text-primary underline">
                Voir l&apos;historique
              </Link>
            )}
          </section>
        )}
        {workout.items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border p-6 text-center text-muted-foreground">
            <p className="font-heading text-xl font-bold text-foreground">Aucun exercice</p>
            <p>
              Ajoute ton premier exercice avec « + Exercice » pour commencer
              {isTemplate ? " la routine" : " la séance"}.
            </p>
            {!isTemplate && (
              <Link
                href={NAV_ITEMS.templates.href}
                className="font-semibold text-primary underline"
              >
                Partir d&apos;une routine
              </Link>
            )}
          </div>
        ) : reorderActive ? (
          <ReorderList
            items={workout.items}
            announce={announce}
            onMoveExercise={(id, toIndex) => apply((w) => moveExercise(w, id, toIndex, now()))}
            onMoveSet={(exerciseId, setId, toIndex) =>
              apply((w) => moveSet(w, exerciseId, setId, toIndex, now()))
            }
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {workout.items.map((item) =>
              item.type === "exercise" ? (
                <li key={item.id}>
                  <ExerciseCard
                    template={isTemplate}
                    exercise={item}
                    readOnly={ended}
                    onChangeSet={(setId, patch) => changeSet(item, setId, patch)}
                    rest={{
                      // Le chrono est unique : une autre carte n'affiche pas son temps.
                      runningId:
                        timer.runningId && item.sets.some((s) => s.id === timer.runningId)
                          ? timer.runningId
                          : null,
                      remaining: timer.remaining,
                      paused: timer.paused,
                      onStart: (setId, seconds) => {
                        timer.start(setId, seconds);
                        announce(`Pause de ${formatClock(seconds)} lancée`);
                      },
                      onPause: () => {
                        timer.pause();
                        announce("Repos en pause");
                      },
                      onResume: () => {
                        timer.resume();
                        announce("Repos repris");
                      },
                      onReset: () => {
                        timer.stop();
                        announce("Repos réinitialisé");
                      },
                    }}
                    onSetVariant={(setId) =>
                      open({ kind: "set-variant", exerciseId: item.id, setId })
                    }
                    onSetRest={(setId) => open({ kind: "set-rest", exerciseId: item.id, setId })}
                    onDuplicateSet={(setId) =>
                      apply((w) => duplicateSet(w, item.id, setId, uuid(), now()))
                    }
                    onDeleteSet={(setId) => deleteSet(item.id, setId)}
                    onAddSet={() => open({ kind: "add-set", exerciseId: item.id })}
                    onEdit={() => open({ kind: "edit-exercise", exerciseId: item.id })}
                  />
                </li>
              ) : (
                <li key={item.id}>
                  <RestRow
                    template={isTemplate}
                    rest={item}
                    readOnly={ended}
                    running={timer.runningId === item.id}
                    remaining={timer.remaining}
                    onToggle={() =>
                      timer.runningId === item.id
                        ? timer.stop()
                        : timer.start(item.id, item.durationSec)
                    }
                    onEdit={() => open({ kind: "rest", restId: item.id })}
                    onDelete={() => deleteRest(item.id)}
                  />
                </li>
              ),
            )}
          </ul>
        )}
        {!ended && !reorderActive && (
          <p className="text-center text-sm text-muted-foreground">
            Glisse une série vers la gauche, ou touche « Supprimer », pour la retirer.
          </p>
        )}
        {reorderActive && (
          <p className="text-center text-sm text-muted-foreground">
            Glisse la poignée, ou touche les flèches, pour déplacer un exercice. « Séries » déplie
            celles d&apos;un exercice. Les pauses gardent leur place.
          </p>
        )}
      </main>
      {!ended &&
        (reorderActive ? (
          <ReorderBar onDone={() => toggleReorder(false)} />
        ) : (
          <BottomBar
            onAddExercise={openAddExercise}
            onAddRest={() => open({ kind: "rest", restId: null })}
            onFullscreen={
              !isTemplate && setPositions.length > 0 ? () => setFullscreen(true) : undefined
            }
          />
        ))}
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
        timer={{
          runningId: timer.runningId,
          remaining: timer.remaining,
          paused: timer.paused,
          onStart: (setId, seconds) => {
            timer.start(setId, seconds);
            announce(`Pause de ${formatClock(seconds)} lancée`);
          },
          onPause: () => {
            timer.pause();
            announce("Repos en pause");
          },
          onResume: () => {
            timer.resume();
            announce("Repos repris");
          },
          onReset: () => {
            timer.stop();
            announce("Repos réinitialisé");
          },
          onStop: () => {
            timer.stop();
            announce("Repos arrêté");
          },
        }}
      />
      <WorkoutSheet
        open={sheet !== null}
        onClose={() => setSheet(null)}
        getReturnFocus={getReturnFocus}
      >
        {renderSheet()}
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
