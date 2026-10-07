"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { WorkoutScreen, WorkoutScreenFallback } from "@/features/workout/workout-screen";

// Une seule route pour la séance du jour et celles de l'historique (`/?seance=<id>`) : l'app reste
// une SPA qu'un service worker peut précharger en entier (ADR 0003), sans route par identifiant.
function SessionRoute() {
  const workoutId = useSearchParams().get("seance");
  return <WorkoutScreen workoutId={workoutId} />;
}

export default function Home() {
  return (
    <Suspense fallback={<WorkoutScreenFallback />}>
      <SessionRoute />
    </Suspense>
  );
}
