import { PWA_ICON_SIZES, renderPwaIcon } from "@/lib/pwa-icon";

// Icônes du manifeste, générées au build : des adresses stables (`/icons/icon-192.png`) que le
// manifeste peut citer, contrairement aux adresses à empreinte des conventions `icon` de Next.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(PWA_ICON_SIZES).map((name) => ({ name }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const size = PWA_ICON_SIZES[name];
  if (!size) return new Response("Introuvable", { status: 404 });
  return renderPwaIcon(size);
}
