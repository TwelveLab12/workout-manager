import { getRingtone, type RingtoneId } from "@/domain/ringtones";
import { renderTimerWav } from "./render-timer-wav";

let player: HTMLAudioElement | undefined;
let objectUrl: string | undefined;

function release(): void {
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = undefined;
}

/** Le lecteur de l'alerte : créé une fois, depuis un geste, puis réutilisé (l'autoplay l'autorise ensuite). */
function getPlayer(): HTMLAudioElement | undefined {
  if (typeof Audio === "undefined") return undefined;
  if (!player) {
    player = new Audio();
    player.addEventListener("ended", () => {
      release();
      clearMediaSession();
    });
  }
  return player;
}

/**
 * Sur l'écran de verrouillage, le téléphone affiche les commandes du lecteur : on y dit de quoi il s'agit,
 * et « pause » est neutralisé (l'arrêter couperait l'alerte en silence ; le repos se règle dans l'application).
 */
function setMediaSession(): void {
  try {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: "Temps de repos en cours",
      artist: "Workout Manager",
    });
    navigator.mediaSession.setActionHandler("pause", () => {});
    navigator.mediaSession.setActionHandler("stop", () => {});
  } catch {
    // Media Session est un confort : son absence ne gêne pas l'alerte.
  }
}

function clearMediaSession(): void {
  try {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.setActionHandler("pause", null);
    navigator.mediaSession.setActionHandler("stop", null);
  } catch {
    // Voir `setMediaSession`.
  }
}

function play(ringtoneId: RingtoneId, silenceSec: number, withMediaSession: boolean): void {
  const audio = getPlayer();
  if (!audio) return;
  cancelAlarm();
  try {
    const wav = renderTimerWav(getRingtone(ringtoneId), silenceSec);
    objectUrl = URL.createObjectURL(new Blob([wav], { type: "audio/wav" }));
    audio.src = objectUrl;
    // Refusé tant que la page n'a reçu aucun geste : l'alerte est alors perdue, sans erreur à montrer.
    audio.play().catch(() => {});
    if (withMediaSession) setMediaSession();
  } catch {
    release();
  }
}

/**
 * Programme la sonnerie dans `seconds` secondes. À appeler depuis un geste de l'utilisateur (valider une
 * série, lancer le chrono) : le navigateur n'accepte de lire de l'audio qu'à cette condition.
 */
export function scheduleAlarm(seconds: number, ringtoneId: RingtoneId): void {
  play(ringtoneId, seconds, true);
}

/** Joue la sonnerie tout de suite (bouton « Écouter »), sans se présenter comme un repos en cours. */
export function previewRingtone(ringtoneId: RingtoneId): void {
  play(ringtoneId, 0, false);
}

/** Annule l'alerte programmée ou en cours. */
export function cancelAlarm(): void {
  if (!player) return;
  player.pause();
  player.removeAttribute("src");
  release();
  clearMediaSession();
}
