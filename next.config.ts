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
};

// Service worker hors ligne (ADR 0009) : compilé au build et servi par `src/app/serwist/[path]`.
export default withSerwist(nextConfig);
