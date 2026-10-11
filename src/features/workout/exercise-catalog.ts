import type { DefaultsOverride, LibraryExercise } from "@/domain/exercise-library";
import type { ExerciseRef, Workout } from "@/domain/workout";

export const EQUIPMENT = [
  "Barre",
  "Haltère",
  "Poulie",
  "Machine",
  "Poids du corps",
  "Kettlebell",
  "Élastique",
] as const;

/** Minuscules, sans accents ni espaces autour : « Soulevé » et « souleve » se valent. */
export function normalize(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
}

/** Un exercice du catalogue, avec ce qu'on en déduit de sa dernière séance. */
export interface CatalogEntry extends ExerciseRef {
  /** Fait avec 2 éléments chargés (toutes les séries en ×2) la dernière fois ; absent sinon. */
  doubled?: true;
  /** Présent quand l'exercice est dans la bibliothèque (ADR 0032) : sa ligne et ses réglages propres. */
  library?: { id: string; defaults: DefaultsOverride };
}

/** Ce que le choix d'un exercice du catalogue apporte à son ajout à la séance. */
export interface PickOptions {
  /** Connu par l'historique ; absent = réglage par défaut. */
  doubled: boolean | undefined;
  /** Réglages propres à l'exercice de la bibliothèque. */
  defaults: DefaultsOverride | undefined;
}

/** Sépare la fiche de l'exercice (qui s'enregistre) de ce que le catalogue en déduit. */
export function splitEntry(entry: CatalogEntry): {
  exercise: ExerciseRef;
  options: PickOptions;
} {
  const { doubled, library, ...exercise } = entry;
  return { exercise, options: { doubled, defaults: library?.defaults } };
}

/**
 * Les exercices déjà saisis, le plus récent d'abord, sans doublon de nom : l'équipement, la
 * description et le nombre d'éléments chargés retenus sont ceux de la dernière fois (ADR 0015 :
 * le réglage vit sur les séries, on le déduit sans changer le modèle).
 */
export function buildCatalog(workouts: readonly Workout[]): CatalogEntry[] {
  // Un modèle n'a rien « fait » : seules les séances réelles alimentent le catalogue.
  const newestFirst = workouts
    .filter((workout) => !workout.template)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const seen = new Set<string>();
  const catalog: CatalogEntry[] = [];
  for (const workout of newestFirst) {
    for (const item of [...workout.items].reverse()) {
      if (item.type !== "exercise") continue;
      const key = normalize(item.exercise.name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const doubled = item.sets.length > 0 && item.sets.every((set) => set.multiplier === 2);
      catalog.push(doubled ? { ...item.exercise, doubled } : item.exercise);
    }
  }
  return catalog;
}

/**
 * Le catalogue complet : les exercices de la bibliothèque, puis ceux déduits de l'historique qu'elle
 * ne remplace pas. La bibliothèque l'emporte sur le nom (comparé sans accents ni casse) ; une ligne
 * supprimée masque l'exercice de l'historique de ce nom, qui sinon reviendrait aussitôt (ADR 0032).
 */
export function mergeCatalog(
  library: readonly LibraryExercise[],
  derived: readonly CatalogEntry[],
): CatalogEntry[] {
  const live = new Map<string, LibraryExercise>();
  const hidden = new Set<string>();
  for (const exercise of library) {
    const key = normalize(exercise.name);
    if (!key) continue;
    if (exercise.deletedAt === null) live.set(key, exercise);
    else hidden.add(key);
  }
  const fromLibrary: CatalogEntry[] = [...live.entries()]
    .sort(([, a], [, b]) => b.updatedAt.localeCompare(a.updatedAt))
    .map(([, exercise]) => ({
      name: exercise.name,
      ...(exercise.equipment ? { equipment: exercise.equipment } : {}),
      ...(exercise.description ? { description: exercise.description } : {}),
      library: { id: exercise.id, defaults: exercise.defaults },
    }));
  const fromHistory = derived.filter((entry) => {
    const key = normalize(entry.name);
    return !live.has(key) && !hidden.has(key);
  });
  return [...fromLibrary, ...fromHistory];
}

export const MAX_SUGGESTIONS = 8;

export interface SearchResult {
  matches: CatalogEntry[];
  /** Un exercice du catalogue porte exactement ce nom. */
  exact: CatalogEntry | undefined;
}

/** Sans saisie : les plus récents. Avec saisie : les noms qui la contiennent. */
export function searchCatalog(catalog: readonly CatalogEntry[], query: string): SearchResult {
  const term = normalize(query);
  if (!term) return { matches: catalog.slice(0, 6), exact: undefined };
  const matches = catalog.filter((entry) => normalize(entry.name).includes(term));
  return {
    matches: matches.slice(0, MAX_SUGGESTIONS),
    exact: matches.find((entry) => normalize(entry.name) === term),
  };
}
