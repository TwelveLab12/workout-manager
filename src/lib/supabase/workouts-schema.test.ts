// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PgliteRemoteStore } from "@/test/pglite-remote-store";
import { createSupabaseTestDatabase, type SupabaseTestDatabase } from "@/test/supabase-database";

// Teste la migration `supabase/migrations/*_workouts.sql` sur un vrai Postgres (PGlite), avec les
// rôles et `auth.uid()` que Supabase fournit en production : le contrôle d'accès ne se vérifie pas
// en lisant du SQL. Chaque requête d'un « compte » passe par SET ROLE authenticated, comme PostgREST.

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";
const W1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const W2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const T0 = "2026-10-07T12:00:00.000Z";
const T1 = "2026-10-07T12:05:00.000Z";
const T2 = "2026-10-07T12:10:00.000Z";

let server: SupabaseTestDatabase;
let db: SupabaseTestDatabase["db"];
const as: SupabaseTestDatabase["as"] = (...args) => server.as(...args);

beforeAll(async () => {
  server = await createSupabaseTestDatabase();
  db = server.db;
});

afterAll(async () => {
  await db.close();
});

beforeEach(async () => {
  await server.reset([ALICE, BOB]);
});

/** Une séance comme l'enverrait l'application : colonnes et document concordent. */
function workout(
  id: string,
  overrides: { updatedAt?: string; deletedAt?: string | null; date?: string } = {},
) {
  const { updatedAt = T0, deletedAt = null, date = "2026-10-07" } = overrides;
  const doc = { id, date, name: "Séance", items: [], createdAt: T0, updatedAt, deletedAt };
  return {
    id,
    date,
    data: JSON.stringify(doc),
    created_at: T0,
    updated_at: updatedAt,
    deleted_at: deletedAt,
  };
}

const INSERT = `insert into public.workouts (id, date, data, created_at, updated_at, deleted_at)
  values ($1, $2, $3::jsonb, $4, $5, $6)`;
const UPSERT = `${INSERT}
  on conflict (user_id, id) do update set date = excluded.date, data = excluded.data,
    created_at = excluded.created_at, updated_at = excluded.updated_at,
    deleted_at = excluded.deleted_at, synced_at = excluded.synced_at`;

const params = (w: ReturnType<typeof workout>) => [
  w.id,
  w.date,
  w.data,
  w.created_at,
  w.updated_at,
  w.deleted_at,
];
const save = (sub: string, w: ReturnType<typeof workout>) => as(sub, UPSERT, params(w));
const stored = async (sub: string, id: string) =>
  (
    await as<{ updated_at: Date; synced_at: Date; data: { updatedAt: string } }>(
      sub,
      "select * from public.workouts where id = $1",
      [id],
    )
  ).rows[0];

/**
 * Attend que l'horloge du serveur avance. Celle de PGlite s'arrête à la milliseconde : sans cette
 * attente, deux écritures successives reçoivent souvent le même `synced_at` (#220).
 */
async function nextServerTick() {
  const now = async () =>
    (await db.query<{ now: Date }>("select clock_timestamp() as now")).rows[0]!.now.getTime();
  const start = await now();
  while ((await now()) <= start);
}

describe("sécurité par ligne", () => {
  it("un compte voit ses séances, et seulement les siennes", async () => {
    await save(ALICE, workout(W1));
    await save(BOB, workout(W2));
    expect((await as(ALICE, "select id from public.workouts")).rows).toEqual([{ id: W1 }]);
    expect((await as(BOB, "select id from public.workouts")).rows).toEqual([{ id: W2 }]);
  });

  it("l'identifiant de l'utilisateur vient de la session quand l'application ne le donne pas", async () => {
    await as(ALICE, INSERT, params(workout(W1)));
    const { rows } = await db.query<{ user_id: string }>("select user_id from public.workouts");
    expect(rows).toEqual([{ user_id: ALICE }]);
  });

  it("refuse d'écrire une séance au nom d'un autre compte", async () => {
    await expect(
      as(
        BOB,
        `insert into public.workouts (user_id, id, date, data, created_at, updated_at)
         values ($1, $2, $3, $4::jsonb, $5, $6)`,
        [ALICE, W1, "2026-10-07", workout(W1).data, T0, T0],
      ),
    ).rejects.toThrow(/row-level security/i);
  });

  it("ne laisse ni modifier ni supprimer les séances d'un autre compte", async () => {
    await save(ALICE, workout(W1));
    const update = await as(BOB, "update public.workouts set date = date where id = $1", [W1]);
    const remove = await as(BOB, "delete from public.workouts where id = $1", [W1]);
    expect(update.affectedRows).toBe(0);
    expect(remove.affectedRows).toBe(0);
    expect(await stored(ALICE, W1)).toBeDefined();
  });

  it("ne permet pas de réécrire l'identifiant d'utilisateur d'une séance", async () => {
    await save(BOB, workout(W2));
    // Deux garde-fous : le déclencheur refuse le changement de propriétaire (il passe en premier),
    // et sans lui la politique d'écriture (with check) le refuserait aussi.
    await expect(
      as(BOB, "update public.workouts set user_id = $1 where id = $2", [ALICE, W2]),
    ).rejects.toThrow(/propriétaire/);
    await expect(
      db
        .exec(`alter table public.workouts disable trigger workouts_guard`)
        .then(() => as(BOB, "update public.workouts set user_id = $1 where id = $2", [ALICE, W2])),
    ).rejects.toThrow(/row-level security/i);
    await db.exec("alter table public.workouts enable trigger workouts_guard");
  });

  it("un visiteur non connecté n'a aucun accès", async () => {
    await save(ALICE, workout(W1));
    await expect(as(null, "select * from public.workouts")).rejects.toThrow(/permission denied/i);
    await expect(as(null, INSERT, params(workout(W2)))).rejects.toThrow(/permission denied/i);
  });

  it("un compte peut purger ses séances définitivement", async () => {
    await save(ALICE, workout(W1));
    expect((await as(ALICE, "delete from public.workouts where id = $1", [W1])).affectedRows).toBe(
      1,
    );
    expect((await as(ALICE, "select id from public.workouts")).rows).toEqual([]);
  });

  it("deux comptes peuvent avoir une séance de même identifiant sans se gêner", async () => {
    await save(ALICE, workout(W1, { updatedAt: T0 }));
    await save(BOB, workout(W1, { updatedAt: T2 }));
    expect((await stored(ALICE, W1))?.data.updatedAt).toBe(T0);
    expect((await stored(BOB, W1))?.data.updatedAt).toBe(T2);
  });

  it("supprimer le compte supprime ses séances", async () => {
    await save(ALICE, workout(W1));
    await save(BOB, workout(W2));
    await db.exec(`delete from auth.users where id = '${ALICE}'`);
    expect((await db.query("select id from public.workouts")).rows).toEqual([{ id: W2 }]);
  });
});

describe("la plus récente gagne (côté serveur)", () => {
  it("une écriture plus récente remplace la séance", async () => {
    await save(ALICE, workout(W1, { updatedAt: T0 }));
    await save(ALICE, workout(W1, { updatedAt: T1 }));
    expect((await stored(ALICE, W1))?.data.updatedAt).toBe(T1);
  });

  it("une écriture plus ancienne est ignorée, sans erreur", async () => {
    await save(ALICE, workout(W1, { updatedAt: T1 }));
    await expect(save(ALICE, workout(W1, { updatedAt: T0 }))).resolves.toBeDefined();
    expect((await stored(ALICE, W1))?.data.updatedAt).toBe(T1);
  });

  it("une écriture du même instant est ignorée aussi", async () => {
    await save(ALICE, workout(W1, { updatedAt: T1 }));
    const before = await stored(ALICE, W1);
    // Une écriture appliquée à tort recevrait une autre heure : sans attente, elle passerait inaperçue.
    await nextServerTick();
    await save(ALICE, workout(W1, { updatedAt: T1 }));
    expect((await stored(ALICE, W1))?.synced_at).toEqual(before?.synced_at);
  });

  it("une mise à jour directe plus ancienne ne touche aucune ligne", async () => {
    await save(ALICE, workout(W1, { updatedAt: T1 }));
    const older = workout(W1, { updatedAt: T0, date: "2026-10-01" });
    const result = await as(
      ALICE,
      "update public.workouts set date = $2, data = $3::jsonb, updated_at = $4 where id = $1",
      [W1, older.date, older.data, older.updated_at],
    );
    expect(result.affectedRows).toBe(0);
  });

  it("une suppression logique plus récente est conservée et reste lisible pour la synchro", async () => {
    await save(ALICE, workout(W1, { updatedAt: T0 }));
    await save(ALICE, workout(W1, { updatedAt: T1, deletedAt: T1 }));
    // Une modification plus ancienne, arrivée après, ne ressuscite pas la séance.
    await save(ALICE, workout(W1, { updatedAt: T0 }));
    const row = await as<{ deleted_at: Date | null }>(
      ALICE,
      "select deleted_at from public.workouts where id = $1",
      [W1],
    );
    expect(row.rows[0]?.deleted_at?.toISOString()).toBe(T1);
  });

  it("une séance supprimée peut être rétablie par une écriture encore plus récente", async () => {
    await save(ALICE, workout(W1, { updatedAt: T1, deletedAt: T1 }));
    await save(ALICE, workout(W1, { updatedAt: T2 }));
    const row = await as<{ deleted_at: Date | null }>(
      ALICE,
      "select deleted_at from public.workouts where id = $1",
      [W1],
    );
    expect(row.rows[0]?.deleted_at).toBeNull();
  });
});

describe("horloge du serveur (synced_at)", () => {
  it("est posée par le serveur, quelle que soit la valeur envoyée", async () => {
    await as(
      ALICE,
      `insert into public.workouts (id, date, data, created_at, updated_at, synced_at)
       values ($1, $2, $3::jsonb, $4, $5, '2000-01-01T00:00:00Z')`,
      [W1, "2026-10-07", workout(W1).data, T0, T0],
    );
    const row = await stored(ALICE, W1);
    expect(row?.synced_at.getFullYear()).toBeGreaterThanOrEqual(2026);
  });

  it("avance à chaque écriture appliquée, pas à une écriture ignorée", async () => {
    await save(ALICE, workout(W1, { updatedAt: T0 }));
    const first = (await stored(ALICE, W1))?.synced_at.getTime() ?? 0;
    await nextServerTick();
    await save(ALICE, workout(W1, { updatedAt: T1 }));
    const second = (await stored(ALICE, W1))?.synced_at.getTime() ?? 0;
    await nextServerTick();
    await save(ALICE, workout(W1, { updatedAt: T0 }));
    const third = (await stored(ALICE, W1))?.synced_at.getTime() ?? 0;
    expect(second).toBeGreaterThan(first);
    expect(third).toBe(second);
  });

  it("permet la lecture incrémentale : seulement ce qui a changé depuis le curseur", async () => {
    // Le curseur de l'application : l'heure, puis l'identifiant. W1 et W2 peuvent donc porter la même
    // heure, W2 reste après le curseur.
    const remote = new PgliteRemoteStore(server, ALICE);
    await save(ALICE, workout(W1));
    await save(ALICE, workout(W2));
    const cursor = (await remote.pull(null, 1)).last;
    expect(cursor?.id).toBe(W1);
    // À l'heure du curseur, la mise à jour de W1 ne serait plus après lui. L'application s'en protège
    // autrement : elle relit un peu avant son curseur (`PULL_OVERLAP_MS`, testé dans `sync.test.ts`).
    await nextServerTick();
    await save(ALICE, workout(W1, { updatedAt: T1 }));
    const changed = await remote.pull(cursor, 10);
    expect(changed.rows.map((row) => row.workout.id)).toEqual([W2, W1]);
    // Rien de nouveau depuis : le curseur suivant ne relit aucune séance.
    expect((await remote.pull(changed.last, 10)).rows).toEqual([]);
  });
});

describe("contraintes de forme", () => {
  const insert = (data: unknown, over: Partial<ReturnType<typeof workout>> = {}) => {
    const base = workout(W1);
    return as(ALICE, INSERT, [
      base.id,
      over.date ?? base.date,
      JSON.stringify(data),
      over.created_at ?? base.created_at,
      over.updated_at ?? base.updated_at,
      over.deleted_at ?? base.deleted_at,
    ]);
  };
  const doc = (changes: Record<string, unknown> = {}): Record<string, unknown> => ({
    ...JSON.parse(workout(W1).data),
    ...changes,
  });

  it("accepte une séance bien formée", async () => {
    await expect(insert(doc())).resolves.toBeDefined();
  });

  it("refuse un document qui n'est pas un objet", async () => {
    await expect(insert([1, 2])).rejects.toThrow(/workouts_data_is_workout/);
  });

  it("refuse un document dont la liste d'éléments n'est pas un tableau", async () => {
    await expect(insert(doc({ items: "aucun" }))).rejects.toThrow(/workouts_data_is_workout/);
  });

  it("refuse un document dont l'identifiant diffère de la colonne", async () => {
    await expect(insert(doc({ id: W2 }))).rejects.toThrow(/workouts_data_is_workout/);
  });

  it("refuse un document dont la date diffère de la colonne", async () => {
    await expect(insert(doc({ date: "2026-01-01" }))).rejects.toThrow(/workouts_data_is_workout/);
  });

  it("refuse une date de mise à jour qui diffère de la colonne (elle départage les conflits)", async () => {
    await expect(insert(doc({ updatedAt: T2 }))).rejects.toThrow(/workouts_data_is_workout/);
  });

  it("refuse un état de suppression qui diffère de la colonne", async () => {
    await expect(insert(doc({ deletedAt: T1 }))).rejects.toThrow(/workouts_data_is_workout/);
  });

  // Une contrainte CHECK dont l'expression vaut NULL est satisfaite : une clé absente, comparée avec
  // « = », passait (#266).
  it.each(["id", "date", "items", "createdAt", "updatedAt"])(
    "refuse un document sans « %s », absent ou nul",
    async (key) => {
      const missing = doc();
      delete missing[key];
      await expect(insert(missing)).rejects.toThrow(/workouts_data_is_workout/);
      await expect(insert(doc({ [key]: null }))).rejects.toThrow(/workouts_data_is_workout/);
    },
  );

  it("accepte une séance non supprimée dont le document n'a pas de « deletedAt »", async () => {
    const missing = doc();
    delete missing.deletedAt;
    await expect(insert(missing)).resolves.toBeDefined();
  });

  it("refuse un document de plus de 1 Mo", async () => {
    const huge = doc({ notes: "x".repeat(1_200_000) });
    await expect(insert(huge)).rejects.toThrow(/workouts_data_size/);
  });
});
