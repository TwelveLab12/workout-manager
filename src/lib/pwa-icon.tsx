import { ImageResponse } from "next/og";

// Pictogramme de l'application : haltère blanc sur le cobalt de l'interface (#1f4fe0). Le dessin
// tient dans les 80 % centraux de l'image, zone que les systèmes conservent quand ils
// découpent une icône « maskable » (cercle, carré arrondi…).
const COBALT = "#1f4fe0";

/** Icônes du manifeste : nom de fichier servi sous `/icons/` et côté en pixels. */
export const PWA_ICON_SIZES: Record<string, number> = {
  "icon-192.png": 192,
  "icon-512.png": 512,
  "icon-maskable-512.png": 512,
};

export function renderPwaIcon(size: number): ImageResponse {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        alignItems: "center",
        justifyContent: "center",
        background: COBALT,
      }}
    >
      <svg
        width={size * 0.7}
        height={size * 0.7}
        viewBox="0 0 512 512"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect x="88" y="192" width="40" height="128" rx="12" fill="#ffffff" />
        <rect x="128" y="160" width="56" height="192" rx="14" fill="#ffffff" />
        <rect x="184" y="236" width="144" height="40" fill="#ffffff" />
        <rect x="328" y="160" width="56" height="192" rx="14" fill="#ffffff" />
        <rect x="384" y="192" width="40" height="128" rx="12" fill="#ffffff" />
      </svg>
    </div>,
    { width: size, height: size },
  );
}
