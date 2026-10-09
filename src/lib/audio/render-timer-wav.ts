import { ringtoneDuration, type Ringtone } from "@/domain/ringtones";

/** Assez pour un bip à ~1 kHz, et léger : 1 minute de silence pèse moins d'1 Mo. */
export const SAMPLE_RATE = 8000;
const HEADER_BYTES = 44;
/** Montée et descente de chaque note, pour éviter le claquement d'un bip coupé net. */
const FADE_SECONDS = 0.01;
/** Silence final, pour que la fin de la sonnerie ne soit pas rognée par le lecteur. */
const TAIL_SECONDS = 0.3;

/**
 * Un fichier WAV (PCM 16 bits, mono) de `silenceSec` secondes de silence suivies de la sonnerie.
 * Joué par un lecteur audio, il sonne à l'heure même quand le téléphone est verrouillé et que les
 * minuteries de la page sont gelées : c'est le navigateur qui tient l'horloge, pas la page.
 */
export function renderTimerWav(ringtone: Ringtone, silenceSec: number): Uint8Array<ArrayBuffer> {
  const lead = Math.round(Math.max(0, silenceSec) * SAMPLE_RATE);
  const total = lead + Math.ceil((ringtoneDuration(ringtone) + TAIL_SECONDS) * SAMPLE_RATE);
  const dataBytes = total * 2;
  const bytes = new Uint8Array(HEADER_BYTES + dataBytes);
  const view = new DataView(bytes.buffer);

  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true); // taille du bloc fmt
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true); // octets par seconde
  view.setUint16(32, 2, true); // octets par échantillon
  view.setUint16(34, 16, true); // bits par échantillon
  text(36, "data");
  view.setUint32(40, dataBytes, true);

  for (const note of ringtone.notes) {
    const first = lead + Math.round(note.start * SAMPLE_RATE);
    const length = Math.round(note.duration * SAMPLE_RATE);
    const fade = Math.max(
      1,
      Math.min(Math.round(FADE_SECONDS * SAMPLE_RATE), Math.floor(length / 2)),
    );
    for (let i = 0; i < length; i++) {
      const envelope = Math.min(1, i / fade, (length - 1 - i) / fade);
      const sample =
        Math.sin((2 * Math.PI * note.frequency * i) / SAMPLE_RATE) * note.gain * envelope;
      const offset = HEADER_BYTES + (first + i) * 2;
      view.setInt16(offset, Math.round(sample * 0x7fff), true);
    }
  }
  return bytes;
}
