import { renderPwaIcon } from "@/lib/pwa-icon";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

// Icône d'écran d'accueil d'iOS, qui n'utilise pas le manifeste.
export default function AppleIcon() {
  return renderPwaIcon(size.width);
}
