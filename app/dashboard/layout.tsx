import Link from "next/link";
import { Logo } from "@/components/logo";
import { deconnecter } from "@/app/(auth)/actions";
import { t } from "@/lib/textes";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-10 border-b border-bordure bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4">
          <Link href="/dashboard" aria-label={t.app.nom} className="inline-flex min-h-11 items-center">
            <Logo />
          </Link>
          <form action={deconnecter}>
            <button type="submit" className="h-10 rounded-lg px-3 text-sm font-medium text-attenue hover:bg-fond hover:text-texte">
              {t.auth.deconnexion}
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6">{children}</main>
    </div>
  );
}
