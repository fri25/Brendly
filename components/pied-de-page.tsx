import Link from "next/link";
import { EDITEUR, LIENS_LEGAUX } from "@/lib/legal";

/** Pied de page commun : pages légales et contact. */
export function PiedDePage({ className = "" }: { className?: string }) {
  const email = EDITEUR.email.startsWith("[") ? null : EDITEUR.email;
  return (
    <footer className={`border-t border-bordure px-5 py-6 text-sm text-attenue ${className}`}>
      <nav aria-label="Informations légales" className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-1 gap-y-1">
        <span className="px-2">© {EDITEUR.nom}</span>
        {LIENS_LEGAUX.map((l) => (
          <Link key={l.href} href={l.href} className="inline-flex min-h-11 items-center px-2 hover:text-texte hover:underline">
            {l.libelle}
          </Link>
        ))}
        {email && (
          <a href={`mailto:${email}`} className="inline-flex min-h-11 items-center px-2 hover:text-texte hover:underline">
            Contact
          </a>
        )}
      </nav>
    </footer>
  );
}
