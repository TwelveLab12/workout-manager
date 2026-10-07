import { withSerwist } from "@serwist/turbopack";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
};

// Service worker hors ligne (ADR 0009) : compilé au build et servi par `src/app/serwist/[path]`.
export default withSerwist(nextConfig);
