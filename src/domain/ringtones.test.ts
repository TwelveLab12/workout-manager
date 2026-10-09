import { describe, expect, it } from "vitest";
import {
  DEFAULT_RINGTONE_ID,
  RINGTONES,
  getRingtone,
  isRingtoneId,
  ringtoneDuration,
} from "./ringtones";

describe("RINGTONES", () => {
  it("a des identifiants uniques et la sonnerie par défaut", () => {
    const ids = RINGTONES.map((ringtone) => ringtone.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain(DEFAULT_RINGTONE_ID);
  });

  it("n'a que des notes jouables, de volume raisonnable", () => {
    for (const ringtone of RINGTONES) {
      expect(ringtone.notes.length).toBeGreaterThan(0);
      for (const note of ringtone.notes) {
        expect(note.frequency).toBeGreaterThan(0);
        expect(note.start).toBeGreaterThanOrEqual(0);
        expect(note.duration).toBeGreaterThan(0);
        expect(note.gain).toBeGreaterThan(0);
        expect(note.gain).toBeLessThanOrEqual(1);
      }
    }
  });

  it("reste courte : une alerte, pas une chanson", () => {
    for (const ringtone of RINGTONES) expect(ringtoneDuration(ringtone)).toBeLessThan(10);
  });
});

describe("getRingtone / isRingtoneId", () => {
  it("retombe sur la première sonnerie pour un identifiant inconnu", () => {
    expect(getRingtone("inconnue")).toBe(RINGTONES[0]);
    expect(isRingtoneId("inconnue")).toBe(false);
    expect(isRingtoneId(DEFAULT_RINGTONE_ID)).toBe(true);
  });
});
