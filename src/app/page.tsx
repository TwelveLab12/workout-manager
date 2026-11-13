"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { isNewTemplate } from "@/features/templates/new-template";
import { WorkoutScreen, WorkoutScreenFallback } from "@/features/workout/workout-screen";

// Une seule route pour la séance du jour et celles de l'historique (`/?seance=<id>`) : l'app reste
// une SPA qu'un service worker peut précharger en entier (ADR 0003), sans route par identifiant.
// Une routine neuve s'y ouvre aussi, en brouillon (`&nouvelle=routine`, ADR 0045).
function SessionRoute() {
  const params = useSearchParams();
  return <WorkoutScreen workoutId={params.get("seance")} newTemplate={isNewTemplate(params)} />;
}

export default function Home() {
  return (
    <Suspense fallback={<WorkoutScreenFallback />}>
      <SessionRoute />
    </Suspense>
  );
}
