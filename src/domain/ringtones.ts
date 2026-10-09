/** Une note de la sonnerie : sinusoïde de `frequency` Hz, `start` et `duration` en secondes. */
export interface RingtoneNote {
  frequency: number;
  start: number;
  duration: number;
  /** Volume entre 0 et 1. */
  gain: number;
}

export interface Ringtone {
  id: string;
  label: string;
  notes: readonly RingtoneNote[];
}

/** Trois salves de trois bips : proche d'un minuteur de téléphone, audible à travers une poche. */
function beepBursts(frequency: number): RingtoneNote[] {
  const notes: RingtoneNote[] = [];
  for (let burst = 0; burst < 3; burst++) {
    for (let beep = 0; beep < 3; beep++) {
      notes.push({ frequency, start: burst * 1.2 + beep * 0.3, duration: 0.18, gain: 0.8 });
    }
  }
  return notes;
}

/**
 * Les sonneries sont synthétisées (aucun fichier : pas de licence, rien à précacher). Pour en proposer
 * d'autres, ajouter une entrée ici ; la préférence ne stocke que l'identifiant.
 */
export const RINGTONES = [
  { id: "classic", label: "Classique", notes: beepBursts(988) },
] as const satisfies readonly Ringtone[];

export type RingtoneId = (typeof RINGTONES)[number]["id"];

export const DEFAULT_RINGTONE_ID: RingtoneId = "classic";

export function isRingtoneId(value: unknown): value is RingtoneId {
  return RINGTONES.some((ringtone) => ringtone.id === value);
}

/** La sonnerie demandée, ou la sonnerie par défaut si l'identifiant est inconnu. */
export function getRingtone(id: string): Ringtone {
  return RINGTONES.find((ringtone) => ringtone.id === id) ?? RINGTONES[0];
}

/** Durée totale de la sonnerie, en secondes. */
export function ringtoneDuration(ringtone: Ringtone): number {
  return Math.max(0, ...ringtone.notes.map((note) => note.start + note.duration));
}
