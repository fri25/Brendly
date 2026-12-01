import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { BandeauHorsLigne, EnregistrementServiceWorker } from "@/components/pwa";
import { MARQUE } from "@/lib/pwa";
import { t } from "@/lib/textes";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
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
      <body className="flex min-h-full flex-col font-sans">
        {children}
        <BandeauHorsLigne />
        <EnregistrementServiceWorker />
      </body>
    </html>
  );
}
