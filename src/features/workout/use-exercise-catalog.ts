"use client";

import { useEffect, useState } from "react";
import { DEFAULT_EQUIPMENT } from "@/domain/equipment";
import {
  APP_DEFAULTS,
  resolveDefaults,
  seedExercise,
  type DefaultsOverride,
  type ExerciseDefaults,
} from "@/domain/exercise-library";
import type { ExerciseRef, Workout } from "@/domain/workout";
import {
  listLibrary,
  loadEquipment,
  loadGlobalDefaults,
} from "@/lib/exercise-library/exercise-library-store";
import { getWorkoutDatabase } from "@/lib/repositories/get-workout-repository";
import type { WorkoutRepository } from "@/lib/repositories/workout-repository";
import {
  buildCatalog,
  mergeCatalog,
  type CatalogEntry,
  type PickOptions,
} from "./exercise-catalog";

interface ExerciseCatalogOptions {
  repository: WorkoutRepository;
  /** La séance à l'écran : ses exercices comptent, même pas encore enregistrés. */
  workout: Workout;
}

/** Ce que propose « Ajouter un exercice » : les exercices connus, leurs réglages, le matériel. */
export function useExerciseCatalog({ repository, workout }: ExerciseCatalogOptions) {
  /** `null` tant que la lecture n'est pas finie. */
  const [entries, setEntries] = useState<CatalogEntry[] | null>(null);
  /** Matériel de l'utilisateur, proposé dans le formulaire d'exercice (ADR 0033). */
  const [equipment, setEquipment] = useState<readonly string[]>(DEFAULT_EQUIPMENT);
  /** Réglages globaux des exercices, lus à l'ouverture de « Ajouter un exercice » (ADR 0032). */
  const [globalDefaults, setGlobalDefaults] = useState<ExerciseDefaults>(APP_DEFAULTS);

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

  /** Relit tout, à chaque ouverture de « Ajouter un exercice ». */
  function reload() {
    setEntries(null);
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
        setEntries(
          mergeCatalog(
            library,
            buildCatalog([...workouts.filter((w) => w.id !== workout.id), workout]),
          ),
        );
      },
      () => setEntries([]),
    );
  }

  /** Les réglages d'un exercice : les siens, sinon les réglages globaux. */
  const defaultsFor = (own: DefaultsOverride | undefined) => resolveDefaults(globalDefaults, own);

  /** La fiche et la première série d'un exercice du catalogue, réglages par défaut appliqués. */
  const seed = (exercise: ExerciseRef, options?: Partial<PickOptions>) =>
    seedExercise(exercise, defaultsFor(options?.defaults), options?.doubled);

  return { entries, equipment, reload, defaultsFor, seed };
}

export type ExerciseCatalog = ReturnType<typeof useExerciseCatalog>;
