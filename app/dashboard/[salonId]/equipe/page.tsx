import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Carte, EnTetePage, LienBouton, Vide } from "@/components/ui";
import { urlPhoto } from "@/lib/photos";
import { exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";

export const metadata: Metadata = { title: t.equipe.titre };

type Coiffeur = {
  id: string;
  nom: string;
  photo_url: string | null;
  specialites: string[];
  actif: boolean;
  profile_id: string | null;
};

export default async function PageEquipe({ params }: { params: Promise<{ salonId: string }> }) {
  const { salonId } = await params;
  const { salon, supabase } = await exigerSalon(salonId);

  const [{ data }, { data: invitations }] = await Promise.all([
    supabase
      .from("coiffeurs")
      .select("id, nom, photo_url, specialites, actif, profile_id")
      .eq("salon_id", salon.id)
      .order("actif", { ascending: false })
      .order("nom")
      .returns<Coiffeur[]>(),
    supabase
      .from("invitations_coiffeurs")
      .select("coiffeur_id")
      .eq("salon_id", salon.id)
      .gt("expire_le", new Date().toISOString()),
  ]);
  const coiffeurs = data ?? [];
  const invites = new Set((invitations ?? []).map((i) => i.coiffeur_id as string));
  const lienNouveau = `/dashboard/${salon.id}/equipe/nouveau`;

  return (
    <>
      <EnTetePage titre={t.equipe.titre} action={<LienBouton href={lienNouveau}>+ {t.equipe.nouveau}</LienBouton>} />
      {coiffeurs.length === 0 ? (
        <Vide action={<LienBouton href={lienNouveau}>{t.equipe.nouveau}</LienBouton>}>{t.equipe.aucun}</Vide>
      ) : (
        <Carte className="p-0 sm:p-0">
          <ul className="divide-y divide-bordure">
            {coiffeurs.map((c) => (
              <li key={c.id}>
                <Link href={`/dashboard/${salon.id}/equipe/${c.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-fond">
                  <Avatar nom={c.nom} photo={c.photo_url} />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-2 font-medium">
                      {c.nom}
                      {!c.actif && <Badge>{t.commun.inactif}</Badge>}
                      {c.profile_id ? (
                        <Badge ton="marque">{t.equipe.compteRelie}</Badge>
                      ) : (
                        invites.has(c.id) && <Badge>{t.equipe.invitationEnCours}</Badge>
                      )}
                    </span>
                    {c.specialites.length > 0 && (
                      <span className="truncate text-sm text-attenue">{c.specialites.join(" · ")}</span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Carte>
      )}
    </>
  );
}

function Avatar({ nom, photo }: { nom: string; photo: string | null }) {
  const url = urlPhoto(photo);
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" loading="lazy" className="size-12 shrink-0 rounded-full object-cover" />;
  }
  return (
    <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-full bg-marque/10 font-semibold text-accent">
      {nom.slice(0, 1).toUpperCase()}
    </span>
  );
}
