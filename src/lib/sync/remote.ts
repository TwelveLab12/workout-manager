import type { Workout } from "@/domain/workout";

/** Une séance telle que le serveur la détient, avec son horloge de lecture. */
export interface RemoteRow {
  workout: Workout;
  /** Horloge du serveur à l'écriture : sert de curseur, jamais comparée aux horloges des appareils. */
  syncedAt: string;
}

/**
 * Position dans la lecture : l'horloge du serveur **et** l'identifiant. L'horloge seule ne suffit pas :
 * deux écritures de même horloge (même instant, ou import en bloc) seraient départagées au hasard,
 * et une lecture par pages « après la dernière » en sauterait une. Avec l'identifiant en second, la
 * position est unique et l'ordre est total.
 */
export interface PullCursor {
  syncedAt: string;
  id: string;
}

export interface PullPage {
  /** Des plus anciennes aux plus récentes écritures du serveur. */
  rows: RemoteRow[];
  /** Documents reçus qui ne passent pas la validation : écartés, jamais écrits en local. */
  invalid: number;
  /**
   * Position de la dernière ligne lue, **valide ou non** : c'est elle qui fait avancer le curseur. Sans
   * elle, une page de documents invalides ferait relire éternellement les mêmes lignes.
   */
  last: PullCursor | null;
  /** Il y a probablement une page suivante. */
  hasMore: boolean;
}

/**
 * Le serveur vu par la synchro (ADR 0012). Plus étroit que `WorkoutRepository` : la synchro ne lit
 * pas séance par séance, elle demande « ce qui a changé » et envoie ce qui est en retard.
 */
export interface RemoteWorkoutStore {
  /** Les écritures situées strictement après `after` dans l'ordre (horloge serveur, identifiant) ; `null` : toutes. */
  pull(after: PullCursor | null, limit: number): Promise<PullPage>;
  /**
   * Envoie une séance. Le serveur n'applique que ce qui est plus récent que ce qu'il a : un envoi
   * ignoré n'est pas une erreur.
   */
  push(userId: string, workout: Workout): Promise<void>;
}

/** Échec d'une requête au serveur (réseau, droits, base) : la synchro réessaiera plus tard. */
export class RemoteError extends Error {
  constructor(
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = "RemoteError";
  }
}
