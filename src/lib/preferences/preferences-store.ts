import { parsePreferences, type Preferences } from "@/domain/preferences";
import type { WorkoutDatabase } from "@/lib/repositories/dexie-workout-repository";

const KEY = "main";

/** Les réglages de l'appareil ; les défauts si rien n'est enregistré. */
export async function loadPreferences(db: WorkoutDatabase): Promise<Preferences> {
  const row = await db.preferences.get(KEY);
  return parsePreferences(row?.value);
}

export async function savePreferences(
  db: WorkoutDatabase,
  preferences: Preferences,
): Promise<void> {
  await db.preferences.put({ key: KEY, value: preferences });
}
