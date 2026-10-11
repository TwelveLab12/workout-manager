import { readdirSync, readFileSync } from "node:fs";
import { PGlite, type Results } from "@electric-sql/pglite";

// Un Postgres en mémoire (PGlite) équipé comme un projet Supabase : rôles, schéma `auth`,
// `auth.uid()`, puis la vraie migration du dépôt. Sert à tester la base et la synchro contre le
// contrat réel (sécurité par ligne, déclencheur « la plus récente gagne », horloge serveur).

export const MIGRATIONS_DIR = "supabase/migrations";

export type Row = Record<string, unknown>;

export interface SupabaseTestDatabase {
  db: PGlite;
  /** Une requête faite par un compte connecté (`sub`) ou, sans `sub`, par un visiteur. */
  as<T extends Row = Row>(sub: string | null, sql: string, params?: unknown[]): Promise<Results<T>>;
  /** Efface les séances et les comptes, puis crée ces comptes. */
  reset(userIds: string[]): Promise<void>;
}

export async function createSupabaseTestDatabase(): Promise<SupabaseTestDatabase> {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema public, auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    grant select on auth.users to authenticated;
  `);
  // Toutes les migrations du dépôt, dans l'ordre où la CLI les applique.
  for (const file of readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    await db.exec(readFileSync(`${MIGRATIONS_DIR}/${file}`, "utf8"));
  }

  return {
    db,
    as: (async (sub: string | null, sql: string, params: unknown[] = []) =>
      db.transaction(async (tx) => {
        await tx.exec(`set local role ${sub ? "authenticated" : "anon"}`);
        if (sub) await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [sub]);
        return tx.query(sql, params);
      })) as SupabaseTestDatabase["as"],
    async reset(userIds) {
      await db.exec("truncate public.workouts, public.library_items; truncate auth.users cascade;");
      for (const id of userIds) await db.exec(`insert into auth.users (id) values ('${id}');`);
    },
  };
}
