/**
 * Les deux valeurs que le navigateur doit connaître pour joindre Supabase, lues sous leurs deux noms
 * possibles. Next n'envoie au navigateur que les variables préfixées `NEXT_PUBLIC_` ; or Vercel met en
 * garde (à juste titre, par défaut) contre ce préfixe sur un nom qui contient « KEY ». On accepte donc
 * aussi `SUPABASE_URL` et `SUPABASE_PUBLISHABLE_KEY`, et `next.config.ts` les expose sous les noms que
 * lit le code (`NEXT_PUBLIC_…`).
 *
 * Rien d'autre n'est jamais exposé : seulement ces deux valeurs, et la clé est la clé *publique*
 * (publishable, `sb_publishable_…`), protégée par la sécurité par ligne. Une clé secrète
 * (`sb_secret_…`, `service_role`) ne doit apparaître nulle part dans ces variables.
 */
export function publicSupabaseEnv(env: Record<string, string | undefined>): Record<string, string> {
  const exposed: Record<string, string> = {};
  const url = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL;
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_PUBLISHABLE_KEY;
  if (url) exposed.NEXT_PUBLIC_SUPABASE_URL = url;
  if (key) exposed.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = key;
  return exposed;
}

/**
 * Vérifie au démarrage (build, `next dev`, `next start`) la configuration exposée par
 * `publicSupabaseEnv` (ADR 0041). Rien du tout reste valide : l'application fonctionne alors sans
 * compte (ADR 0011). En revanche une URL sans clé, une clé sans URL ou une URL invalide est une erreur
 * de configuration : elle arrête le démarrage au lieu de laisser une application sans compte, en
 * silence.
 */
export function assertPublicSupabaseEnv(exposed: Record<string, string>): void {
  const url = exposed.NEXT_PUBLIC_SUPABASE_URL;
  const key = exposed.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url && !key) return;
  if (!url || !key) {
    const missing = url ? "la clé publique (SUPABASE_PUBLISHABLE_KEY)" : "l'URL (SUPABASE_URL)";
    throw new Error(
      `Configuration Supabase incomplète : il manque ${missing}. Renseigner les deux variables, ou aucune pour une application sans compte (voir .env.example).`,
    );
  }
  let protocol: string;
  try {
    protocol = new URL(url).protocol;
  } catch {
    protocol = "";
  }
  if (protocol !== "https:" && protocol !== "http:") {
    throw new Error(`URL Supabase invalide : « ${url} » (attendu : http(s)://…).`);
  }
}
