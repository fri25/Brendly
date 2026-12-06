import Link from "next/link";
import { Logo } from "@/components/logo";
import { deconnecter } from "@/app/(auth)/actions";
import { t } from "@/lib/textes";

const LIENS = [
  { href: "/admin", libelle: t.admin.salons },
  { href: "/admin/paiements", libelle: t.admin.paiements },
  { href: "/admin/avis", libelle: t.admin.avis },
  { href: "/admin/parametres", libelle: t.admin.parametres },
];

/** Espace super-admin. Chaque page vérifie le rôle (exigerSuperAdmin) : 404 sinon. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-10 border-b border-bordure bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between px-4">
          <Link href="/admin" className="inline-flex min-h-11 items-center">
            <Logo suffixe={t.admin.titre} />
          </Link>
          <form action={deconnecter}>
            <button type="submit" className="h-10 rounded-lg px-3 text-sm font-medium text-attenue hover:bg-fond hover:text-texte">
              {t.auth.deconnexion}
            </button>
          </form>
        </div>
        <nav className="mx-auto w-full max-w-4xl overflow-x-auto px-4 pb-2">
          <ul className="flex gap-1 whitespace-nowrap">
            {LIENS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="inline-flex h-9 items-center rounded-full px-3 text-sm font-medium text-attenue hover:bg-fond hover:text-texte">
                  {l.libelle}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-6">{children}</main>
    </div>
  );
}
