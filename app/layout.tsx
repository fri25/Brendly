import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { FocusPremiereErreur } from "@/components/focus-erreur";
import { BandeauHorsLigne, EnregistrementServiceWorker } from "@/components/pwa";
import { MARQUE } from "@/lib/pwa";
import { urlSite } from "@/lib/site";
import { t } from "@/lib/textes";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Rend absolues les URL d'Open Graph (og:image…) : obligatoire pour les aperçus WhatsApp et Facebook.
  metadataBase: new URL(urlSite()),
  title: { default: t.app.nom, template: `%s · ${t.app.nom}` },
  description: t.app.slogan,
  applicationName: t.app.nom,
  // Écran d'accueil iOS (l'icône vient de app/apple-icon.png, le manifest de app/manifest.ts).
  appleWebApp: { capable: true, title: t.app.nom, statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: MARQUE,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${geistSans.variable} h-full antialiased`}>
      {/* Des extensions du navigateur (ColorZilla…) ajoutent des attributs à <body> avant React : écart sans conséquence. */}
      <body className="flex min-h-full flex-col font-sans" suppressHydrationWarning>
        {children}
        <BandeauHorsLigne />
        <EnregistrementServiceWorker />
        <FocusPremiereErreur />
      </body>
    </html>
  );
}
