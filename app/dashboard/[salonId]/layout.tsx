import Link from "next/link";
import { Suspense } from "react";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { OngletsSalon } from "@/components/onglets-salon";
import { Squelette } from "@/components/ui";
import { dateSuspension, joursRestants, type EtatAbonnement } from "@/lib/abonnement";
import { lireParametres } from "@/lib/abonnement-serveur";
import { exigerAccesSalon, exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";

type Props = { children: React.ReactNode; params: Promise<{ salonId: string }> };

/** L'essai qui se termine est signalé dans tout le dashboard à partir de J-7. */
const ALERTE_ESSAI_JOURS = 7;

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
  // Propriétaire ou coiffeur relié : chaque page vérifie ensuite ses propres droits.
  const { salon, supabase, role } = await exigerAccesSalon(salonId);
  // L'abonnement ne regarde que le propriétaire (et n'est lisible que par lui).
  const { data: abonnement } =
    role === "proprietaire"
      ? await supabase
          .from("abonnements")
          .select("statut, essai_fin, periode_fin")
          .eq("salon_id", salon.id)
          .maybeSingle<EtatAbonnement>()
      : { data: null };

  return (
    <div className="flex flex-col gap-3">
      {abonnement && <BandeauAbonnement salonId={salon.id} fuseau={salon.fuseau_horaire} abonnement={abonnement} />}
      <div className="flex flex-col gap-0.5">
        <Link href="/dashboard" className="text-sm text-attenue hover:text-texte">
          ← {t.nav.mesSalons}
        </Link>
        <p className="text-xl font-bold">{salon.nom}</p>
        <p className="font-mono text-sm text-attenue break-all">/{salon.slug}</p>
      </div>
      <OngletsSalon salonId={salon.id} role={role} />
    </div>
  );
}

async function BandeauAbonnement({ salonId, fuseau, abonnement }: { salonId: string; fuseau: string; abonnement: EtatAbonnement }) {
  const ta = t.abonnement;
  let texte: string | null = null;
  let grave = false;

  if (abonnement.statut === "suspendu") {
    texte = ta.bandeauSuspendu;
    grave = true;
  } else if (abonnement.statut === "en_retard") {
    const { grace_jours } = await lireParametres((await exigerSalon(salonId)).supabase);
    const d = dateSuspension(abonnement, grace_jours);
    texte = ta.bandeauRetard(d ? formatInTimeZone(d, fuseau, "d MMMM", { locale: fr }) : "—");
    grave = true;
  } else if (abonnement.statut === "essai") {
    const n = joursRestants(abonnement, new Date());
    if (n <= ALERTE_ESSAI_JOURS) texte = ta.bandeauEssai(n);
  }
  if (!texte) return null;

  return (
    <Link
      href={`/dashboard/${salonId}/abonnement`}
      role={grave ? "alert" : "status"}
      className={`flex flex-col gap-1 rounded-xl border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between ${
        grave ? "border-erreur/30 bg-erreur/10 text-erreur" : "border-marque/30 bg-marque/10 text-accent"
      }`}
    >
      <span className="font-medium">{texte}</span>
      <span className="font-semibold underline-offset-4 hover:underline">{ta.voir} →</span>
    </Link>
  );
}
