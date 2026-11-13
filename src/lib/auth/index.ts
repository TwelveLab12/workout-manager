import { getSupabaseClient } from "@/lib/supabase/client";
import type { AuthService } from "./auth-service";
import { SupabaseAuthService } from "./supabase-auth-service";

export * from "./auth-service";

let instance: AuthService | null | undefined;

/** Le service d'authentification, ou `null` quand le projet n'est pas configuré (l'app reste locale). */
export function getAuthService(): AuthService | null {
  if (instance !== undefined) return instance;
  const client = getSupabaseClient();
  instance = client
    ? new SupabaseAuthService(client, () => `${window.location.origin}/reglages`)
    : null;
  return instance;
}
