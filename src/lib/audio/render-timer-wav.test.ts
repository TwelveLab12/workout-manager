import { describe, expect, it } from "vitest";
import { RINGTONES, ringtoneDuration } from "@/domain/ringtones";
import { SAMPLE_RATE, renderTimerWav } from "./render-timer-wav";

const ringtone = RINGTONES[0];

function samples(wav: Uint8Array): Int16Array {
  return new Int16Array(wav.buffer, 44, (wav.length - 44) / 2);
}

describe("renderTimerWav", () => {
  it("produit un en-tête WAV PCM 16 bits mono cohérent avec sa taille", () => {
    const wav = renderTimerWav(ringtone, 10);
    const view = new DataView(wav.buffer);
    const text = (offset: number) => String.fromCharCode(...wav.slice(offset, offset + 4));
    expect([text(0), text(8), text(12), text(36)]).toEqual(["RIFF", "WAVE", "fmt ", "data"]);
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(SAMPLE_RATE);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(4, true)).toBe(wav.length - 8);
    expect(view.getUint32(40, true)).toBe(wav.length - 44);
  });

  it("dure le silence demandé plus la sonnerie", () => {
    const wav = renderTimerWav(ringtone, 30);
    const seconds = samples(wav).length / SAMPLE_RATE;
    expect(seconds).toBeGreaterThanOrEqual(30 + ringtoneDuration(ringtone));
    expect(seconds).toBeLessThan(30 + ringtoneDuration(ringtone) + 1);
  });

  it("est muet jusqu'à l'échéance, puis sonne", () => {
    const data = samples(renderTimerWav(ringtone, 5));
    const lead = 5 * SAMPLE_RATE;
    expect(data.subarray(0, lead).every((sample) => sample === 0)).toBe(true);
    expect(data.subarray(lead).some((sample) => Math.abs(sample) > 5000)).toBe(true);
  });

  it("ne dépasse jamais l'amplitude maximale (pas de saturation)", () => {
    const data = samples(renderTimerWav(ringtone, 1));
    expect(Math.max(...data.map(Math.abs))).toBeLessThan(0x7fff);
  });

  it("sonne tout de suite pour un silence nul ou négatif", () => {
    for (const silence of [0, -5]) {
      const data = samples(renderTimerWav(ringtone, silence));
      expect(data.slice(0, SAMPLE_RATE / 2).some((sample) => sample !== 0)).toBe(true);
    }
  });
});
