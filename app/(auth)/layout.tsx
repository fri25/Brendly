import Link from "next/link";
import { t } from "@/lib/textes";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-10">
      <Link href="/" className="text-lg font-bold text-accent">
        {t.app.nom}
      </Link>
      {children}
    </main>
  );
}
