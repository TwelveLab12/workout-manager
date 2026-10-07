import type { WorkoutDatabase } from "@/lib/repositories/dexie-workout-repository";

/**
 * Ce que l'utilisateur a décidé pour les séances déjà présentes sur l'appareil quand il se connecte :
 *  - `send` : les envoyer au compte ;
 *  - `keep` : les garder sur l'appareil seulement (elles ne partent que si on les modifie ensuite).
 */
export type SyncConsent = "send" | "keep";

export type ConsentCheck =
  | { status: "granted"; consent: SyncConsent }
  | {
      status: "needed";
      /** Séances déjà sur l'appareil, que le premier envoi emporterait. */
      localCount: number;
      /** L'appareil a déjà été relié à un autre compte : ses séances s'ajouteraient à celui-ci. */
      otherAccount: boolean;
    };

const PREFIX = "consent:";
const key = (userId: string) => `${PREFIX}${userId}`;

/**
 * Faut-il demander avant d'envoyer ? Jamais pour un appareil vide, ni pour un compte déjà décidé.
 * Sinon oui : des séances saisies hors compte, ou liées à un autre compte, ne partent pas vers un
 * compte sans accord.
 */
export async function checkConsent(db: WorkoutDatabase, userId: string): Promise<ConsentCheck> {
  const stored = (await db.syncMeta.get(key(userId)))?.value;
  if (stored === "send" || stored === "keep") return { status: "granted", consent: stored };

  const localCount = await db.workouts.count();
  if (localCount === 0) {
    await db.syncMeta.put({ key: key(userId), value: "send" });
    return { status: "granted", consent: "send" };
  }
  const known = await db.syncMeta.where("key").startsWith(PREFIX).toArray();
  return {
    status: "needed",
    localCount,
    otherAccount: known.some((row) => row.key !== key(userId)),
  };
}

/** Enregistre le choix. `keep` note les séances actuelles comme déjà connues du serveur : elles ne partent pas. */
export async function grantConsent(
  db: WorkoutDatabase,
  userId: string,
  consent: SyncConsent,
): Promise<void> {
  if (consent === "keep") {
    const existing = await db.workouts.toArray();
    await db.syncState.bulkPut(
      existing.map((workout) => ({
        userId,
        workoutId: workout.id,
        remoteUpdatedAt: workout.updatedAt,
      })),
    );
  }
  await db.syncMeta.put({ key: key(userId), value: consent });
}

/** Oublie tout ce que la synchro sait d'un compte (suppression du compte) : un futur compte repart de zéro. */
export async function forgetAccount(db: WorkoutDatabase, userId: string): Promise<void> {
  await db.syncState.where("userId").equals(userId).delete();
  await db.syncMeta
    .where("key")
    .anyOf([key(userId), `pullCursor:${userId}`])
    .delete();
}
