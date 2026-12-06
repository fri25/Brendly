import Link from "next/link";
import { Logo } from "@/components/logo";
import { PiedDePage } from "@/components/pied-de-page";
import { t } from "@/lib/textes";

/** Pages légales : texte long, en colonne lisible. */
export default function LayoutLegal({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex h-16 w-full max-w-3xl items-center px-5">
        <Link href="/" aria-label={t.app.nom} className="inline-flex min-h-11 items-center">
          <Logo taille="lg" />
        </Link>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pt-4 pb-16">
        <article className="texte-legal flex flex-col gap-4 leading-relaxed">{children}</article>
      </main>
      <PiedDePage />
    </div>
  );
}
