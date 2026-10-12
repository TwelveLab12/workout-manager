import Link from "next/link";
import { PageHeader } from "@/features/navigation/page-header";

// Next's built-in 404 has no <main> landmark (axe: landmark-one-main, region). Keep the same
// structure as other pages: the shared header (menu included), then a <main> with the skip-link
// target id. The single h1 is the header's.
export default function NotFound() {
  return (
    <>
      <PageHeader title="Page introuvable" current={null} />
      <main id="contenu" className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pb-10">
        <p>La page demandée n&apos;existe pas ou a été déplacée.</p>
        <p>
          <Link href="/" className="underline underline-offset-4">
            Revenir à l&apos;accueil
          </Link>
        </p>
      </main>
    </>
  );
}
