import Link from "next/link";
import { Suspense } from "react";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { NavigationSalon } from "@/components/onglets-salon";
import { Squelette } from "@/components/ui";
import { dateSuspension, echeance, joursRestants, type EtatAbonnement } from "@/lib/abonnement";
import { lireParametres } from "@/lib/abonnement-serveur";
import { blocageReservation, type Blocage } from "@/lib/preparation";
import { exigerAccesSalon, exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";

type Props = { children: React.ReactNode; params: Promise<{ salonId: string }> };

/** L'essai ou le mois payé qui se termine est signalé dans tout le dashboard à partir de J-7. */
const ALERTE_ECHEANCE_JOURS = 7;

/**
 * Mobile : identité du salon, sections en rangée défilable, puis la page.
 * Grand écran : identité et sections dans une colonne latérale fixe, la page à droite.
 * Les bandeaux (abonnement, préparation) restent au-dessus du contenu.
 */
export default function SalonLayout({ children, params }: Props) {
  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:items-start lg:gap-10">
      {/* params est une donnée de requête : lue derrière un Suspense (Cache Components). */}
      <Suspense fallback={<Squelette className="h-24 lg:h-96" />}>
        <BarreSalon params={params} />
      </Suspense>
      <div className="flex min-w-0 flex-col gap-6">
        <Suspense fallback={null}>
          <Bandeaux params={params} />
        </Suspense>
        {children}
      </div>
    </div>
  );
}

async function BarreSalon({ params }: { params: Props["params"] }) {
  const { salonId } = await params;
  // Propriétaire ou coiffeur relié : chaque page vérifie ensuite ses propres droits.
  const { salon, role } = await exigerAccesSalon(salonId);

  return <NavigationSalon salonId={salon.id} nom={salon.nom} slug={salon.slug} role={role} />;
}

/** Alertes réservées au propriétaire : abonnement à régulariser, salon pas encore réservable. */
async function Bandeaux({ params }: { params: Props["params"] }) {
  const { salonId } = await params;
  const { salon, supabase, role } = await exigerAccesSalon(salonId);
  if (role !== "proprietaire") return null;

  const [{ data: abonnement }, blocage, { data: images }] = await Promise.all([
    supabase
      .from("abonnements")
      .select("statut, essai_fin, periode_fin")
      .eq("salon_id", salon.id)
      .maybeSingle<EtatAbonnement>(),
    lireBlocage(supabase, salon.id),
    supabase.from("salons").select("logo_url, couverture_url").eq("id", salon.id).maybeSingle(),
  ]);
  // Une fois réservable, une page sans aucune photo fait vide : on le suggère (sans bloquer).
  const sansPhoto = !blocage && images && !images.logo_url && !images.couverture_url;
  if (!abonnement && !blocage && !sansPhoto) return null;

  return (
    // empty:hidden : le bandeau d'abonnement peut n'avoir rien à dire.
    <div className="flex flex-col gap-3 empty:hidden">
      {abonnement && <BandeauAbonnement salonId={salon.id} fuseau={salon.fuseau_horaire} abonnement={abonnement} />}
      {blocage && <BandeauPreparation salonId={salon.id} blocage={blocage} />}
      {sansPhoto && (
        <Link
          href={`/dashboard/${salon.id}/salon`}
          className="flex flex-col gap-1 rounded-xl border border-bordure bg-surface px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{t.preparation.photo.raison}</span>
          <span className="shrink-0 font-semibold text-accent underline-offset-4 hover:underline">{t.preparation.photo.action} →</span>
        </Link>
      )}
    </div>
  );
}

type Supabase = Awaited<ReturnType<typeof exigerAccesSalon>>["supabase"];

/** Ce qui empêche les clients de réserver (null si le salon est réservable). */
async function lireBlocage(supabase: Supabase, salonId: string): Promise<Blocage | null> {
  const [{ data: services }, { data: coiffeurs }, { count: nbPlagesSalon }] = await Promise.all([
    supabase.from("services").select("id").eq("salon_id", salonId).eq("actif", true),
    supabase
      .from("coiffeurs")
      .select("actif, coiffeurs_services(service_id), horaires_coiffeurs(jour_semaine)")
      .eq("salon_id", salonId)
      .returns<{ actif: boolean; coiffeurs_services: { service_id: string }[]; horaires_coiffeurs: unknown[] }[]>(),
    supabase.from("horaires_salon").select("salon_id", { count: "exact", head: true }).eq("salon_id", salonId),
  ]);
  return blocageReservation({
    servicesActifs: (services ?? []).map((s) => s.id as string),
    coiffeurs: (coiffeurs ?? []).map((c) => ({
      actif: c.actif,
      services: c.coiffeurs_services.map((l) => l.service_id),
      nbPlages: c.horaires_coiffeurs.length,
    })),
    nbPlagesSalon: nbPlagesSalon ?? 0,
  });
}

const LIEN_BLOCAGE: Record<Blocage, string> = {
  service: "services/nouveau",
  coiffeur: "equipe/nouveau",
  liaison: "equipe",
  horaires: "equipe",
  ouverture: "horaires",
};

function BandeauPreparation({ salonId, blocage }: { salonId: string; blocage: Blocage }) {
  const tp = t.preparation;
  return (
    <Link
      href={`/dashboard/${salonId}/${LIEN_BLOCAGE[blocage]}`}
      role="status"
      className="flex flex-col gap-1 rounded-xl border border-marque/30 bg-marque/10 px-4 py-3 text-sm text-accent sm:flex-row sm:items-center sm:justify-between"
    >
      <span className="flex flex-col">
        <span className="font-semibold">{tp.titre}</span>
        <span>{tp[blocage].raison}</span>
      </span>
      <span className="shrink-0 font-semibold underline-offset-4 hover:underline">{tp[blocage].action} →</span>
    </Link>
  );
}

async function BandeauAbonnement({ salonId, fuseau, abonnement }: { salonId: string; fuseau: string; abonnement: EtatAbonnement }) {
  const ta = t.abonnement;
  let texte: string | null = null;
  let grave = false;
  let lien: string = ta.voir;

  if (abonnement.statut === "suspendu") {
    texte = ta.bandeauSuspendu;
    grave = true;
  } else if (abonnement.statut === "en_retard") {
    const { grace_jours } = await lireParametres((await exigerSalon(salonId)).supabase);
    const d = dateSuspension(abonnement, grace_jours);
    texte = ta.bandeauRetard(d ? formatInTimeZone(d, fuseau, "d MMMM", { locale: fr }) : "—");
    grave = true;
  } else if (abonnement.statut === "essai" || abonnement.statut === "actif") {
    // Essai ou mois payé qui se termine dans 7 jours ou moins : on montre comment payer.
    const e = echeance(abonnement);
    if (e && joursRestants(abonnement, new Date()) <= ALERTE_ECHEANCE_JOURS) {
      const date = formatInTimeZone(e, fuseau, "d MMMM", { locale: fr });
      texte = abonnement.statut === "essai" ? ta.bandeauFinEssai(date) : ta.bandeauFinAbonnement(date);
      lien = ta.voirCommentPayer;
    }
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
      <span className="font-semibold underline-offset-4 hover:underline">{lien} →</span>
    </Link>
  );
}
