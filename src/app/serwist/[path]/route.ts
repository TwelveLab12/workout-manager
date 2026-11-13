import { createSerwistRoute } from "@serwist/turbopack";

// Une nouvelle révision à chaque build : le service worker voit le changement et remplace les
// pages précachées. Sur Vercel, le commit identifie le déploiement ; ailleurs, un identifiant
// aléatoire suffit puisque chaque build produit de toute façon un nouveau worker.
const revision = process.env.VERCEL_GIT_COMMIT_SHA ?? crypto.randomUUID();

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute(
  {
    // Les pages de l'app (ADR 0008, ADR 0027 et 0044 pour les routines, ADR 0032 pour les exercices) :
    // tout le reste (scripts, styles, polices) est précaché par Serwist à partir du build. Une séance
    // se lit dans IndexedDB, aucune page n'est propre à une séance.
    additionalPrecacheEntries: [
      { url: "/", revision },
      { url: "/historique", revision },
      { url: "/routines", revision },
      { url: "/exercices", revision },
    ],
    // Tout ce que le build produit (scripts, styles, polices), et rien de `public/` : l'application
    // n'y garde que des fichiers qui ne servent pas hors ligne. Par défaut, Serwist précacherait aussi
    // tout `public/` (ici des images du gabarit Next et les données de démonstration), et omettrait
    // les polices, qui ne seraient alors disponibles hors ligne qu'après un premier chargement.
    globPatterns: [".next/static/**/*.{js,css,ico,svg,png,woff,woff2,webmanifest}"],
    // next/font émet un fichier par sous-ensemble Unicode ; seuls ceux marqués « .p. » (préchargés, soit
    // le sous-ensemble latin, qui couvre le français) servent ici. Les autres se téléchargeraient pour
    // rien, et le cache d'exécution garde ceux qu'un jour la page demanderait.
    manifestTransforms: [
      async (entries) => ({
        manifest: entries.filter(
          (entry) => !/\/media\/[^/]+-s\.(?!p\.)[^./]+\.woff2$/.test(entry.url),
        ),
        warnings: [],
      }),
    ],
    swSrc: "src/sw/sw.ts",
    useNativeEsbuild: true,
  },
);
