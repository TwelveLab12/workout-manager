"use client";

import Link from "next/link";
import { useState } from "react";
import { LoadState } from "@/components/load-state";
import { NAV_ITEMS } from "@/features/navigation/nav-items";
import { PageHeader } from "@/features/navigation/page-header";
import { usePreferences } from "@/features/preferences/use-preferences";
import { NEW_TEMPLATE_LABEL } from "@/features/templates/new-template";
import { getWorkoutRepository } from "@/lib/repositories/get-workout-repository";
import type { WorkoutRepository } from "@/lib/repositories/workout-repository";
import { ReadyWorkoutSession } from "./ready-workout-session";
import { sessionLabel } from "./session-heading";
import { useWorkoutSession } from "./use-workout-session";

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
  const { state, undo, ...session } = useWorkoutSession({ repository, workoutId, newTemplate });
  // Lus en même temps que la séance, pas après elle : un son coupé dans les réglages ne doit pas sonner
  // parce qu'une série est validée juste après l'affichage.
  const { preferences } = usePreferences();

  if (state.status === "ready") {
    return (
      <ReadyWorkoutSession
        {...session}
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
            <Link href={NAV_ITEMS.history.href} className="font-semibold text-primary underline">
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
