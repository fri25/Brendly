import type { Metadata } from "next";
import Link from "next/link";
import { Badge, EnTetePage, LienBouton, Vide } from "@/components/ui";
import { formaterDuree, formaterPrix } from "@/lib/format";
import { urlPhoto } from "@/lib/photos";
import { exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";

export const metadata: Metadata = { title: t.modeles.titre };

type Modele = {
  id: string;
  titre: string;
  photos: string[];
  prix: number | null;
  duree_min: number | null;
  actif: boolean;
  services: { nom: string; prix: number; duree_min: number } | null;
};

export default async function PageModeles({ params }: { params: Promise<{ salonId: string }> }) {
  const { salonId } = await params;
  const { salon, supabase } = await exigerSalon(salonId);

  const { data } = await supabase
    .from("modeles")
    .select("id, titre, photos, prix, duree_min, actif, services(nom, prix, duree_min)")
    .eq("salon_id", salon.id)
    .order("created_at", { ascending: false })
    .returns<Modele[]>();
  const modeles = data ?? [];
  const lienNouveau = `/dashboard/${salon.id}/modeles/nouveau`;

  return (
    <>
      <EnTetePage titre={t.modeles.titre} action={<LienBouton href={lienNouveau}>+ {t.modeles.nouveau}</LienBouton>} />
      {modeles.length === 0 ? (
        <Vide action={<LienBouton href={lienNouveau}>{t.modeles.nouveau}</LienBouton>}>{t.modeles.aucun}</Vide>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {modeles.map((m) => {
            const photo = urlPhoto(m.photos[0]);
            const prix = m.prix ?? m.services?.prix ?? null;
            const duree = m.duree_min ?? m.services?.duree_min ?? null;
            return (
              <li key={m.id}>
                <Link
                  href={`/dashboard/${salon.id}/modeles/${m.id}`}
                  className="flex h-full flex-col overflow-hidden rounded-2xl border border-bordure bg-surface shadow-sm hover:border-marque"
                >
                  {photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photo} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                  ) : (
                    <div className="aspect-square w-full bg-marque/10" aria-hidden />
                  )}
                  <div className="flex flex-col gap-1 p-3">
                    <span className="font-medium leading-tight">{m.titre}</span>
                    <span className="text-sm text-attenue">
                      {[formaterPrix(prix, salon.devise), formaterDuree(duree)].filter(Boolean).join(" · ")}
                    </span>
                    {!m.actif && (
                      <span>
                        <Badge>{t.commun.inactif}</Badge>
                      </span>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
