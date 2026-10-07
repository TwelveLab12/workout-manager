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

/**
 * Les exercices déjà saisis, le plus récent d'abord, sans doublon de nom : l'équipement et la
 * description retenus sont ceux de la dernière fois.
 */
export function buildCatalog(workouts: readonly Workout[]): ExerciseRef[] {
  const newestFirst = [...workouts].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
  );
  const seen = new Set<string>();
  const catalog: ExerciseRef[] = [];
  for (const workout of newestFirst) {
    for (const item of [...workout.items].reverse()) {
      if (item.type !== "exercise") continue;
      const key = normalize(item.exercise.name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      catalog.push(item.exercise);
    }
  }
  return catalog;
}

export const MAX_SUGGESTIONS = 8;

export interface SearchResult {
  matches: ExerciseRef[];
  /** Un exercice du catalogue porte exactement ce nom. */
  exact: ExerciseRef | undefined;
}

/** Sans saisie : les plus récents. Avec saisie : les noms qui la contiennent. */
export function searchCatalog(catalog: readonly ExerciseRef[], query: string): SearchResult {
  const term = normalize(query);
  if (!term) return { matches: catalog.slice(0, 6), exact: undefined };
  const matches = catalog.filter((entry) => normalize(entry.name).includes(term));
  return {
    matches: matches.slice(0, MAX_SUGGESTIONS),
    exact: matches.find((entry) => normalize(entry.name) === term),
  };
}
