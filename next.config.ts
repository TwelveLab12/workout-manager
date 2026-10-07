import { withSerwist } from "@serwist/turbopack";
import type { NextConfig } from "next";
import { publicSupabaseEnv } from "./src/lib/supabase/public-env";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  // L'URL et la clé publique de Supabase, sous les noms lus par le code, quel que soit le nom donné dans
  // l'environnement (voir src/lib/supabase/public-env.ts).
  env: publicSupabaseEnv(process.env),
};

// Service worker hors ligne (ADR 0009) : compilé au build et servi par `src/app/serwist/[path]`.
export default withSerwist(nextConfig);
