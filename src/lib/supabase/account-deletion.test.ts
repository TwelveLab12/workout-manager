// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createSupabaseTestDatabase, type SupabaseTestDatabase } from "@/test/supabase-database";

// `delete_my_account()` : le droit à l'effacement, testé sur la vraie migration (voir
// workouts-schema.test.ts pour la mise en place du Postgres de test).

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";
const T0 = "2026-10-07T12:00:00.000Z";

let server: SupabaseTestDatabase;
beforeAll(async () => {
  server = await createSupabaseTestDatabase();
});
afterAll(async () => {
  await server.db.close();
});
beforeEach(async () => {
  await server.reset([ALICE, BOB]);
  for (const [user, id] of [
    [ALICE, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"],
    [ALICE, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab"],
    [BOB, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"],
  ] as const) {
    const doc = {
      id,
      date: "2026-10-07",
      items: [],
      createdAt: T0,
      updatedAt: T0,
      deletedAt: null,
    };
    await server.as(
      user,
      `insert into public.workouts (id, date, data, created_at, updated_at) values ($1, $2, $3::jsonb, $4, $5)`,
      [id, doc.date, JSON.stringify(doc), T0, T0],
    );
  }
});

const users = async () =>
  (await server.db.query<{ id: string }>("select id from auth.users order by id")).rows.map(
    (r) => r.id,
  );
const workoutOwners = async () =>
  (
    await server.db.query<{ user_id: string }>("select distinct user_id from public.workouts")
  ).rows.map((r) => r.user_id);

describe("delete_my_account", () => {
  it("supprime le compte de l'appelant et toutes ses séances", async () => {
    await server.as(ALICE, "select public.delete_my_account()");
    expect(await users()).toEqual([BOB]);
    expect(await workoutOwners()).toEqual([BOB]);
  });

  it("ne touche ni au compte ni aux séances des autres", async () => {
    await server.as(ALICE, "select public.delete_my_account()");
    const bobs = await server.as(BOB, "select id from public.workouts");
    expect(bobs.rows).toHaveLength(1);
  });

  it("ne supprime jamais que l'appelant, quoi qu'on lui passe", async () => {
    // Aucun paramètre : il n'y a pas de moyen de désigner un autre compte.
    await expect(server.as(ALICE, "select public.delete_my_account($1)", [BOB])).rejects.toThrow(
      /does not exist|function/i,
    );
    expect(await users()).toEqual([ALICE, BOB]);
  });

  it("refuse un visiteur non connecté", async () => {
    await expect(server.as(null, "select public.delete_my_account()")).rejects.toThrow(
      /permission denied/i,
    );
    expect(await users()).toEqual([ALICE, BOB]);
  });

  it("refuse une session sans identité, même avec le droit d'exécuter", async () => {
    await expect(
      server.db.transaction(async (tx) => {
        await tx.exec("set local role authenticated");
        await tx.query(`select set_config('request.jwt.claims', '{"role":"authenticated"}', true)`);
        await tx.query("select public.delete_my_account()");
      }),
    ).rejects.toThrow(/connecté/);
    expect(await users()).toEqual([ALICE, BOB]);
  });

  it("n'est pas appelable sans droit d'exécution explicite (rien n'est public par défaut)", async () => {
    const { rows } = await server.db.query<{
      anon: boolean;
      authenticated: boolean;
      public: boolean;
    }>(`
      select has_function_privilege('anon', 'public.delete_my_account()', 'execute') as anon,
             has_function_privilege('authenticated', 'public.delete_my_account()', 'execute') as authenticated,
             has_function_privilege('public', 'public.delete_my_account()', 'execute') as public`);
    expect(rows[0]).toEqual({ anon: false, authenticated: true, public: false });
  });
});
