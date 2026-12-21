import { existsSync, readdirSync, readFileSync } from "node:fs";
import { PGlite, type Results } from "@electric-sql/pglite";

// Un Postgres en mémoire (PGlite) équipé comme un projet Supabase : les rôles de l'API, un schéma
// `auth` minimal, puis les migrations du dépôt dans l'ordre où la CLI les applique. Teste les
// migrations, la sécurité par ligne et la synchro contre le contrat réel, sans Docker, dans
// `pnpm test`. Repris du module supabase de claude-kit (#265), plus `reset()`, propre au projet.

export const MIGRATIONS_DIR = "supabase/migrations";

export type Row = Record<string, unknown>;

export interface SupabaseTestDatabase {
  db: PGlite;
  /** Une requête faite comme la fait l'API : par un compte connecté (`sub`) ou, sans, un visiteur. */
  as<T extends Row = Row>(sub: string | null, sql: string, params?: unknown[]): Promise<Results<T>>;
  /** Efface les séances, la bibliothèque et les comptes, puis crée ces comptes. */
  reset(userIds: string[]): Promise<void>;
}

/** Les migrations du dépôt, triées comme la CLI les applique (horodatage en tête du nom). */
export function migrationFiles(dir = MIGRATIONS_DIR): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort();
}

export async function createSupabaseTestDatabase(): Promise<SupabaseTestDatabase> {
  const db = new PGlite();
  // Comme Supabase, l'identité passe par les claims du JWT (`request.jwt.claims`, en JSON).
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
    $$;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(auth.jwt() ->> 'sub', '')::uuid
    $$;
    create function auth.role() returns text language sql stable as $$
      select nullif(auth.jwt() ->> 'role', '')
    $$;
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant execute on all functions in schema auth to anon, authenticated, service_role;
  `);
  for (const file of migrationFiles()) {
    await db.exec(readFileSync(`${MIGRATIONS_DIR}/${file}`, "utf8"));
  }

  return {
    db,
    as: (async (sub: string | null, sql: string, params: unknown[] = []) =>
      db.transaction(async (tx) => {
        await tx.exec(`set local role ${sub ? "authenticated" : "anon"}`);
        const claims = sub ? { sub, role: "authenticated" } : { role: "anon" };
        await tx.query("select set_config('request.jwt.claims', $1, true)", [
          JSON.stringify(claims),
        ]);
        return tx.query(sql, params);
      })) as SupabaseTestDatabase["as"],
    async reset(userIds) {
      await db.exec("truncate public.workouts, public.library_items; truncate auth.users cascade;");
      for (const id of userIds) await db.exec(`insert into auth.users (id) values ('${id}');`);
    },
  };
}
