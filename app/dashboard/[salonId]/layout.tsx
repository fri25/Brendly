import Link from "next/link";
import { Suspense } from "react";
import { OngletsSalon } from "@/components/onglets-salon";
import { Squelette } from "@/components/ui";
import { exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";

type Props = { children: React.ReactNode; params: Promise<{ salonId: string }> };

export default function SalonLayout({ children, params }: Props) {
  return (
    <>
      {/* params est une donnée de requête : lue derrière un Suspense (Cache Components). */}
      <Suspense fallback={<Squelette className="h-24" />}>
        <EnTeteSalon params={params} />
      </Suspense>
      {children}
    </>
  );
}

async function EnTeteSalon({ params }: { params: Props["params"] }) {
  const { salonId } = await params;
  const { salon } = await exigerSalon(salonId);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <Link href="/dashboard" className="text-sm text-attenue hover:text-texte">
          ← {t.nav.mesSalons}
        </Link>
        <p className="text-xl font-bold">{salon.nom}</p>
        <p className="font-mono text-sm text-attenue break-all">/{salon.slug}</p>
      </div>
      <OngletsSalon salonId={salon.id} />
    </div>
  );
}
