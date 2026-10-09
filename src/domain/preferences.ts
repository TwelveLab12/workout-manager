import { z } from "zod";
import { DEFAULT_RINGTONE_ID, isRingtoneId, type RingtoneId } from "./ringtones";

/** Réglages de l'appareil : ils ne font pas partie des séances et ne sont pas synchronisés. */
export interface Preferences {
  /** Sonner à la fin d'un temps de repos. */
  soundEnabled: boolean;
  ringtone: RingtoneId;
  /** Garder l'écran allumé pendant un temps de repos. */
  keepScreenAwake: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  soundEnabled: true,
  ringtone: DEFAULT_RINGTONE_ID,
  keepScreenAwake: false,
};

const stored = z.object({
  soundEnabled: z.boolean().catch(DEFAULT_PREFERENCES.soundEnabled),
  ringtone: z
    .string()
    .refine(isRingtoneId)
    .catch(DEFAULT_PREFERENCES.ringtone) as z.ZodType<RingtoneId>,
  keepScreenAwake: z.boolean().catch(DEFAULT_PREFERENCES.keepScreenAwake),
});

/** Lit des réglages enregistrés : une valeur absente ou inconnue retombe sur son défaut. */
export function parsePreferences(value: unknown): Preferences {
  const parsed = stored.safeParse(value ?? {});
  return parsed.success ? parsed.data : DEFAULT_PREFERENCES;
}
