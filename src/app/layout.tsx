import type { Metadata, Viewport } from "next";
import { SerwistProvider } from "@serwist/turbopack/react";
import { AccountProvider } from "@/features/account/account-provider";
import { Barlow, Barlow_Condensed } from "next/font/google";
import Script from "next/script";
import "./globals.css";

const barlow = Barlow({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

// Titres et chiffres : la chasse étroite garde les valeurs lisibles sur un écran de téléphone.
const barlowCondensed = Barlow_Condensed({
  variable: "--font-barlow-condensed",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

// Le thème suit le réglage du système (pas de bascule manuelle) : la classe `dark` est posée avant
// le premier rendu pour éviter un flash, puis mise à jour si le réglage change.
const THEME_SCRIPT = `(function(){var m=matchMedia("(prefers-color-scheme: dark)");function a(){document.documentElement.classList.toggle("dark",m.matches)}a();m.addEventListener("change",a)})()`;

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef0f4" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1017" },
  ],
};

export const metadata: Metadata = {
  applicationName: "Workout Manager",
  appleWebApp: { capable: true, title: "Workout", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  title: { default: "Workout Manager", template: "%s | Workout Manager" },
  description: "Suivi d'entraînements, utilisable hors ligne.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      className={`${barlow.variable} ${barlowCondensed.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
        <Script id="theme" strategy="beforeInteractive">
          {THEME_SCRIPT}
        </Script>
        <a
          href="#contenu"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-background focus:px-3 focus:py-2"
        >
          Aller au contenu principal
        </a>
        {/* Pas de service worker en développement : il masquerait les changements. */}
        <SerwistProvider
          swUrl="/serwist/sw.js"
          disable={process.env.NODE_ENV === "development"}
          // Par défaut, Serwist recharge la page quand le réseau revient. Avec un réseau de salle de
          // sport qui va et vient, cela effacerait une saisie en cours (feuille ouverte, série en cours).
          reloadOnOnline={false}
        >
          <AccountProvider>{children}</AccountProvider>
        </SerwistProvider>
      </body>
    </html>
  );
}
