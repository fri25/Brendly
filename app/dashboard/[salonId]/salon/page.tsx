import type { Metadata } from "next";
import Link from "next/link";
import { Carte, EnTetePage } from "@/components/ui";
import { exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { grouperParCategorie } from "@/lib/vitrine";
import { enregistrerProfilSalon } from "./actions";
import { FormulaireProfilSalon, type ProfilSalon } from "./formulaire";

export const metadata: Metadata = { title: t.profilSalon.titre };

export default async function PageProfilSalon({ params }: { params: Promise<{ salonId: string }> }) {
  const { salonId } = await params;
  const { salon, supabase } = await exigerSalon(salonId);

  const [{ data: profil }, { data: services }] = await Promise.all([
    supabase
      .from("salons")
      .select("nom, description, adresse, ville, telephone, whatsapp, couleur, logo_url, couverture_url, ordre_categories")
      .eq("id", salon.id)
      .single<ProfilSalon & { ordre_categories: string[] }>(),
    supabase.from("services").select("categorie").eq("salon_id", salon.id).not("categorie", "is", null),
  ]);
  if (!profil) return null;

  // Catégories réellement utilisées, dans l'ordre affiché sur la page publique.
  const categories = grouperParCategorie(
    (services ?? []) as { categorie: string | null }[],
    profil.ordre_categories,
    t.services.sansCategorie,
  ).map(([c]) => c);

  return (
    <>
      <EnTetePage
        titre={t.profilSalon.titre}
        action={
          <Link href={`/${salon.slug}`} target="_blank" className="text-sm font-semibold text-accent hover:underline">
            {t.profilSalon.voirPage} ↗
          </Link>
        }
      />
      <p className="-mt-3 text-sm text-attenue">{t.profilSalon.description}</p>
      <Carte>
        <FormulaireProfilSalon
          action={enregistrerProfilSalon.bind(null, salon.id)}
          salonId={salon.id}
          profil={profil}
          categories={categories}
        />
      </Carte>
      <p className="text-xs text-attenue">{t.profilSalon.slugFixe(salon.slug)}</p>
    </>
  );
}
