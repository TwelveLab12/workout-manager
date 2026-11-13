"use client";

import { Button } from "@/components/ui/button";
import { previewRingtone } from "@/lib/audio/rest-alarm";
import { usePreferences } from "./use-preferences";

/** Réglages de l'alerte de fin de repos (ADR 0021) : propres à l'appareil, jamais synchronisés. */
export function AlertSettings() {
  const { preferences, loaded, update } = usePreferences();

  return (
    <section aria-labelledby="alert-title" className="flex flex-col gap-3">
      {/* Focalisable par script : cible du sommaire de la page Réglages. */}
      <h2
        id="alert-title"
        tabIndex={-1}
        className="font-heading text-xl font-bold outline-offset-4"
      >
        Alerte de fin de repos
      </h2>
      {/* Case décochée par défaut tant que la lecture n'est pas finie : évite d'afficher un état faux. */}
      <fieldset disabled={!loaded} className="flex flex-col gap-1">
        <label className="flex min-h-12 items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            checked={preferences.soundEnabled}
            onChange={(event) => update({ soundEnabled: event.target.checked })}
            aria-describedby="sound-hint"
            className="accent-primary size-6 shrink-0"
          />
          <span>
            Jouer un son à la fin du repos
            <span id="sound-hint" className="text-muted-foreground block font-normal">
              Il sonne aussi quand le téléphone est verrouillé. Le volume média du téléphone
              s&apos;applique.
            </span>
          </span>
        </label>
        <label className="flex min-h-12 items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            checked={preferences.keepScreenAwake}
            onChange={(event) => update({ keepScreenAwake: event.target.checked })}
            aria-describedby="awake-hint"
            className="accent-primary size-6 shrink-0"
          />
          <span>
            Garder l&apos;écran allumé pendant le repos
            <span id="awake-hint" className="text-muted-foreground block font-normal">
              Consomme plus de batterie.
            </span>
          </span>
        </label>
      </fieldset>
      <Button
        variant="outline"
        disabled={!loaded}
        className="h-auto min-h-12 py-2 text-base whitespace-normal"
        onClick={() => previewRingtone(preferences.ringtone)}
      >
        Écouter le son
      </Button>
    </section>
  );
}
