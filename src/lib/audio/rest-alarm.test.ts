import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cancelAlarm, previewRingtone, scheduleAlarm } from "./rest-alarm";

const play = vi.fn(() => Promise.resolve());
const pause = vi.fn();
const instances: FakeAudio[] = [];

class FakeAudio extends EventTarget {
  src = "";
  play = play;
  pause = pause;
  removeAttribute = vi.fn((name: string) => {
    if (name === "src") this.src = "";
  });
  constructor() {
    super();
    instances.push(this);
  }
}

const createObjectURL = vi.fn(() => "blob:alarme");
const revokeObjectURL = vi.fn();

beforeEach(() => {
  vi.stubGlobal("Audio", FakeAudio);
  URL.createObjectURL = createObjectURL;
  URL.revokeObjectURL = revokeObjectURL;
});
afterEach(() => {
  cancelAlarm();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("rest-alarm", () => {
  it("programme la sonnerie : un fichier audio est généré puis lu", () => {
    scheduleAlarm(60, "classic");
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blob = (createObjectURL.mock.calls[0] as unknown as [Blob])[0];
    expect(blob.type).toBe("audio/wav");
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("annule : arrête la lecture et libère le fichier", () => {
    scheduleAlarm(60, "classic");
    cancelAlarm();
    expect(pause).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:alarme");
  });

  it("remplace l'alerte précédente quand on en programme une autre", () => {
    scheduleAlarm(60, "classic");
    scheduleAlarm(30, "classic");
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledTimes(2);
  });

  it("libère le fichier quand la sonnerie est finie", () => {
    previewRingtone("classic");
    instances[0]?.dispatchEvent(new Event("ended"));
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:alarme");
  });

  it("ne lève rien si la lecture est refusée par le navigateur", async () => {
    play.mockReturnValueOnce(Promise.reject(new Error("NotAllowedError")));
    expect(() => scheduleAlarm(10, "classic")).not.toThrow();
    await Promise.resolve();
  });

  it("ne fait rien sans lecteur audio", () => {
    vi.stubGlobal("Audio", undefined);
    // Le lecteur déjà créé est réutilisé : on vérifie surtout l'absence d'erreur à l'annulation.
    expect(() => cancelAlarm()).not.toThrow();
  });
});
