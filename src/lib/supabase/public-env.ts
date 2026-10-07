/**
 * Les deux valeurs que le navigateur doit connaître pour joindre Supabase, lues sous leurs deux noms
 * possibles. Next n'envoie au navigateur que les variables préfixées `NEXT_PUBLIC_` ; or Vercel met en
 * garde (à juste titre, par défaut) contre ce préfixe sur un nom qui contient « KEY ». On accepte donc
 * aussi `SUPABASE_URL` et `SUPABASE_ANON_KEY`, et `next.config.ts` les expose sous les noms que lit
 * le code (`NEXT_PUBLIC_…`).
 *
 * Rien d'autre n'est jamais exposé : seulement ces deux valeurs, et la clé est la clé *publique*
 * (publishable / anon), protégée par la sécurité par ligne. Une clé `service_role` ou « secret » ne doit
 * apparaître nulle part dans ces variables.
 */
export function publicSupabaseEnv(env: Record<string, string | undefined>): Record<string, string> {
  const exposed: Record<string, string> = {};
  const url = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL;
  const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY;
  if (url) exposed.NEXT_PUBLIC_SUPABASE_URL = url;
  if (key) exposed.NEXT_PUBLIC_SUPABASE_ANON_KEY = key;
  return exposed;
}
