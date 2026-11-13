import { withSerwist } from "@serwist/turbopack";
import type { NextConfig } from "next";
import { assertPublicSupabaseEnv, publicSupabaseEnv } from "./src/lib/supabase/public-env";

// L'URL et la clé publique de Supabase, sous les noms lus par le code, quel que soit le nom donné dans
// l'environnement (voir src/lib/supabase/public-env.ts). Une configuration incomplète arrête le
// démarrage (ADR 0041).
const supabaseEnv = publicSupabaseEnv(process.env);
assertPublicSupabaseEnv(supabaseEnv);

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  env: supabaseEnv,
  // Pages renommées (ADR 0043) : l'ancienne adresse redirige de façon temporaire (307), pour les
  // favoris et les liens de connexion déjà envoyés, et reste réutilisable plus tard (une 308 serait
  // gardée en cache par les navigateurs). La requête suit la redirection, le fragment
  // (`#sauvegarde-titre`) aussi (navigateur). Liste vérifiée par `e2e/routes.ts` (REDIRECTS).
  redirects: async () => [
    { source: "/compte", destination: "/reglages", permanent: false },
    { source: "/modeles", destination: "/routines", permanent: false },
  ],
};

// Service worker hors ligne (ADR 0009) : compilé au build et servi par `src/app/serwist/[path]`.
export default withSerwist(nextConfig);
