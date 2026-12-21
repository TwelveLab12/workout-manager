import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

export type AppSupabaseClient = SupabaseClient<Database>;

let instance: AppSupabaseClient | null | undefined;

/**
 * Le client Supabase du navigateur, ou `null` quand le projet n'est pas configuré : l'application
 * reste alors entièrement locale, sans erreur. L'URL et la clé publique sont lues par leur nom
 * complet, seule forme que Next remplace au build.
 */
export function getSupabaseClient(): AppSupabaseClient | null {
  if (instance !== undefined) return instance;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  instance = url && key ? createClient<Database>(url, key) : null;
  return instance;
}
