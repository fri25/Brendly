import Link from "next/link";
import { Logo } from "@/components/logo";
import { PiedDePage } from "@/components/pied-de-page";
import { t } from "@/lib/textes";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-10">
        <Link href="/" aria-label={t.app.nom} className="inline-flex min-h-11 items-center self-start">
          <Logo />
        </Link>
        {children}
      </main>
      <PiedDePage />
    </>
  );
}
