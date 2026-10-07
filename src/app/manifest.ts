import type { MetadataRoute } from "next";

// Les couleurs reprennent le fond de l'interface en clair (`--background`) : elles servent à
// l'écran de démarrage et à la barre d'état avant que la page ne s'affiche.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Workout Manager",
    short_name: "Workout",
    description: "Suivi d'entraînements, utilisable hors ligne.",
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#eef0f4",
    theme_color: "#eef0f4",
    categories: ["health", "fitness", "sports"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
