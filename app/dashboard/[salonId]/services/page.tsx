import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Carte, EnTetePage, LienBouton, Vide } from "@/components/ui";
import { formaterDuree, formaterPrix } from "@/lib/format";
import { exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";

export const metadata: Metadata = { title: t.services.titre };

type Service = {
  id: string;
  nom: string;
  categorie: string | null;
  duree_min: number;
  prix: number;
  actif: boolean;
  coiffeurs_services: { coiffeur_id: string }[];
};

export default async function PageServices({ params }: { params: Promise<{ salonId: string }> }) {
  const { salonId } = await params;
  const { salon, supabase } = await exigerSalon(salonId);

  const { data } = await supabase
    .from("services")
    .select("id, nom, categorie, duree_min, prix, actif, coiffeurs_services(coiffeur_id)")
    .eq("salon_id", salon.id)
    .order("categorie", { nullsFirst: false })
    .order("nom")
    .returns<Service[]>();
  const services = data ?? [];

  const parCategorie = new Map<string, Service[]>();
  for (const s of services) {
    const cat = s.categorie ?? t.services.sansCategorie;
    parCategorie.set(cat, [...(parCategorie.get(cat) ?? []), s]);
  }

  const lienNouveau = `/dashboard/${salon.id}/services/nouveau`;

  return (
    <>
      <EnTetePage titre={t.services.titre} action={<LienBouton href={lienNouveau}>+ {t.services.nouveau}</LienBouton>} />
      {services.length === 0 ? (
        <Vide action={<LienBouton href={lienNouveau}>{t.services.nouveau}</LienBouton>}>{t.services.aucun}</Vide>
      ) : (
        [...parCategorie].map(([categorie, liste]) => (
          <section key={categorie} className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-attenue">{categorie}</h2>
            <Carte className="p-0 sm:p-0">
              <ul className="divide-y divide-bordure">
                {liste.map((s) => (
                  <li key={s.id}>
                    <Link
                      href={`/dashboard/${salon.id}/services/${s.id}`}
                      className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-fond"
                    >
                      <span className="flex flex-col gap-0.5">
                        <span className="flex flex-wrap items-center gap-2 font-medium">
                          {s.nom}
                          {!s.actif && <Badge>{t.commun.inactif}</Badge>}
                          {/* Aucun coiffeur ne le réalise : invisible à la réservation en ligne. */}
                          {s.actif && s.coiffeurs_services.length === 0 && <Badge ton="marque">{t.services.sansCoiffeur}</Badge>}
                        </span>
                        <span className="text-sm text-attenue">{formaterDuree(s.duree_min)}</span>
                      </span>
                      <span className="shrink-0 font-semibold">{formaterPrix(s.prix, salon.devise)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Carte>
          </section>
        ))
      )}
    </>
  );
}
