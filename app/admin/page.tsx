import type { Metadata } from "next";
import Link from "next/link";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { Badge, Carte, EnTetePage, Vide } from "@/components/ui";
import { echeance, type StatutAbonnement } from "@/lib/abonnement";
import { exigerSuperAdmin } from "@/lib/admin";
import { formaterPrix } from "@/lib/format";
import { creerClientServeur } from "@/lib/supabase/server";
import { t } from "@/lib/textes";

export const metadata: Metadata = { title: t.admin.titre };

const STATUTS: StatutAbonnement[] = ["essai", "actif", "en_retard", "suspendu"];
const FUSEAU = "Africa/Porto-Novo";

type Salon = {
  id: string;
  nom: string;
  slug: string;
  ville: string | null;
  profiles: { nom: string } | null;
  abonnements: {
    id: string;
    statut: StatutAbonnement;
    essai_fin: string | null;
    periode_fin: string | null;
    paiements_abonnement: { montant: number; devise: string; statut: string; created_at: string }[];
  } | null;
};

/** Tableau de bord global (F1.6, F9.8) : salons, statuts, échéances, derniers paiements. */
export default async function PageAdmin({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  await exigerSuperAdmin();
  const { statut } = await searchParams;
  const filtre = STATUTS.includes(statut as StatutAbonnement) ? (statut as StatutAbonnement) : null;

  // Client de l'utilisateur : la RLS donne au super-admin l'accès à tous les salons.
  const supabase = await creerClientServeur();
  let requete = supabase
    .from("salons")
    .select(
      "id, nom, slug, ville, profiles(nom), abonnements!inner(id, statut, essai_fin, periode_fin, paiements_abonnement(montant, devise, statut, created_at))",
    )
    .order("created_at", { ascending: false })
    .limit(500);
  if (filtre) requete = requete.eq("abonnements.statut", filtre);

  const [{ data }, { data: tous }, { count: enAttente }] = await Promise.all([
    requete.returns<Salon[]>(),
    supabase.from("abonnements").select("statut"),
    supabase.from("paiements_abonnement").select("id", { count: "exact", head: true }).eq("statut", "en_attente"),
  ]);
  const salons = data ?? [];
  const compte = (s: StatutAbonnement) => (tous ?? []).filter((a) => a.statut === s).length;
  const date = (d: Date | null) => (d ? formatInTimeZone(d, FUSEAU, "d MMM yyyy", { locale: fr }) : "—");

  return (
    <>
      <EnTetePage titre={t.admin.salons} />

      {(enAttente ?? 0) > 0 && (
        <Link href="/admin/paiements" className="rounded-xl border border-marque/30 bg-marque/10 px-4 py-3 text-sm font-semibold text-marque">
          {t.admin.paiements} : {enAttente} →
        </Link>
      )}

      <div className="-mx-4 overflow-x-auto px-4">
        <div className="flex gap-2 whitespace-nowrap">
          {[null, ...STATUTS].map((s) => (
            <Link
              key={s ?? "tous"}
              href={s ? `/admin?statut=${s}` : "/admin"}
              aria-current={filtre === s ? "page" : undefined}
              className={`rounded-full px-4 py-2 text-sm font-medium ${filtre === s ? "bg-marque text-white" : "border border-bordure bg-surface text-attenue"}`}
            >
              {s ? `${t.abonnement[s]} (${compte(s)})` : `${t.admin.tous} (${(tous ?? []).length})`}
            </Link>
          ))}
        </div>
      </div>

      {salons.length === 0 ? (
        <Vide>{t.admin.aucunSalon}</Vide>
      ) : (
        <Carte className="p-0 sm:p-0">
          <ul className="divide-y divide-bordure">
            {salons.map((s) => {
              const abo = s.abonnements;
              const dernier = [...(abo?.paiements_abonnement ?? [])]
                .filter((p) => p.statut === "valide")
                .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
              return (
                <li key={s.id}>
                  <Link href={`/admin/salons/${s.id}`} className="flex flex-col gap-1 px-5 py-4 hover:bg-fond sm:flex-row sm:items-center sm:justify-between">
                    <span className="flex flex-col">
                      <span className="font-medium">{s.nom}</span>
                      <span className="text-sm text-attenue">
                        {[s.profiles?.nom, s.ville, `/${s.slug}`].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="flex flex-col gap-1 text-sm sm:items-end">
                      {abo && <Badge ton={abo.statut === "en_retard" || abo.statut === "suspendu" ? "marque" : "neutre"}>{t.abonnement[abo.statut]}</Badge>}
                      <span className="text-attenue">
                        {t.admin.echeance} : {abo ? date(echeance(abo)) : "—"}
                        {dernier && ` · ${t.admin.dernierPaiement} : ${formaterPrix(dernier.montant, dernier.devise)} (${date(new Date(dernier.created_at))})`}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Carte>
      )}
    </>
  );
}
