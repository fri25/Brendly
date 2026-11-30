import type { Metadata } from "next";
import Link from "next/link";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { BoutonAction } from "@/components/bouton-action";
import { Carte, EnTetePage, Vide } from "@/components/ui";
import { exigerSuperAdmin } from "@/lib/admin";
import { creerClientServeur } from "@/lib/supabase/server";
import { t } from "@/lib/textes";
import { modererAvisAction } from "../actions";

export const metadata: Metadata = { title: t.admin.avis };

type AvisSignale = {
  id: string;
  note: number;
  commentaire: string | null;
  signale_le: string | null;
  created_at: string;
  salons: { id: string; nom: string } | null;
};

/** Modération (F8.3) : le propriétaire signale, le super-admin décide de masquer ou non. */
export default async function PageAdminAvis() {
  await exigerSuperAdmin();
  const supabase = await creerClientServeur();
  const { data } = await supabase
    .from("avis")
    .select("id, note, commentaire, signale_le, created_at, salons(id, nom)")
    .eq("signale", true)
    .eq("masque", false)
    .order("signale_le")
    .returns<AvisSignale[]>();
  const avis = data ?? [];

  return (
    <>
      <EnTetePage titre={t.admin.avis} />
      {avis.length === 0 ? (
        <Vide>{t.admin.aucunAvisSignale}</Vide>
      ) : (
        <ul className="flex flex-col gap-3">
          {avis.map((a) => (
            <li key={a.id}>
              <Carte className="flex flex-col gap-2 p-4 sm:p-5">
                {a.salons && (
                  <Link href={`/admin/salons/${a.salons.id}`} className="font-semibold hover:text-marque">
                    {a.salons.nom}
                  </Link>
                )}
                <span className="text-lg text-marque" role="img" aria-label={`${a.note} sur 5`}>
                  {"★".repeat(a.note)}
                  <span className="text-bordure">{"★".repeat(5 - a.note)}</span>
                </span>
                <p>{a.commentaire ?? t.avis.sansCommentaire}</p>
                <p className="text-xs text-attenue">
                  {formatInTimeZone(a.created_at, "Africa/Porto-Novo", "d MMM yyyy", { locale: fr })}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <BoutonAction action={modererAvisAction.bind(null, a.id, "masquer")} libelle={t.admin.masquer} variante="plein" />
                  <BoutonAction action={modererAvisAction.bind(null, a.id, "conserver")} libelle={t.admin.conserver} />
                </div>
              </Carte>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
