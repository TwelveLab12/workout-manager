// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SETTINGS_ID } from "@/domain/exercise-library";
import { createSupabaseTestDatabase, type SupabaseTestDatabase } from "@/test/supabase-database";

// Teste les contraintes de forme de `library_items` sur un vrai Postgres (PGlite), comme
// `workouts-schema.test.ts` pour les séances. L'accès, les conflits et la synchro de cette table
// sont testés dans `src/lib/sync/library-sync.test.ts`.

const ALICE = "11111111-1111-4111-8111-111111111111";
const E1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const E2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const T0 = "2026-10-11T12:00:00.000Z";
const T1 = "2026-10-11T12:05:00.000Z";

let server: SupabaseTestDatabase;

beforeAll(async () => {
  server = await createSupabaseTestDatabase();
});

afterAll(async () => {
  await server.db.close();
});

beforeEach(async () => {
  await server.reset([ALICE]);
});

describe.each([
  { kind: "exercise", id: E1 },
  { kind: "settings", id: SETTINGS_ID },
])("contraintes de forme : $kind", ({ kind, id }) => {
  const doc = (changes: Record<string, unknown> = {}): Record<string, unknown> => ({
    id,
    createdAt: T0,
    updatedAt: T0,
    deletedAt: null,
    ...changes,
  });
  const insert = (data: unknown) =>
    server.as(
      ALICE,
      `insert into public.library_items (id, kind, data, created_at, updated_at)
       values ($1, $2, $3::jsonb, $4, $4)`,
      [id, kind, JSON.stringify(data), T0],
    );

  it("accepte un document bien formé", async () => {
    await expect(insert(doc())).resolves.toBeDefined();
  });

  it("refuse un document qui n'est pas un objet", async () => {
    await expect(insert([1, 2])).rejects.toThrow(/library_items_data_is_item/);
  });

  it.each([
    ["id", E2],
    ["createdAt", T1],
    ["updatedAt", T1],
    ["deletedAt", T1],
  ])("refuse un document dont « %s » diffère de la colonne", async (key, value) => {
    await expect(insert(doc({ [key]: value }))).rejects.toThrow(/library_items_data_is_item/);
  });

  // Une contrainte CHECK dont l'expression vaut NULL est satisfaite : une clé absente, comparée avec
  // « = », passait (#266).
  it.each(["id", "createdAt", "updatedAt"])(
    "refuse un document sans « %s », absent ou nul",
    async (key) => {
      const missing = doc();
      delete missing[key];
      await expect(insert(missing)).rejects.toThrow(/library_items_data_is_item/);
      await expect(insert(doc({ [key]: null }))).rejects.toThrow(/library_items_data_is_item/);
    },
  );

  it("accepte un document non supprimé qui n'a pas de « deletedAt »", async () => {
    const missing = doc();
    delete missing.deletedAt;
    await expect(insert(missing)).resolves.toBeDefined();
  });
});
