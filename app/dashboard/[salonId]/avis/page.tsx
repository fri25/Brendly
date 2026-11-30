import type { Metadata } from "next";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { BoutonAction } from "@/components/bouton-action";
import { Badge, Carte, EnTetePage, Vide } from "@/components/ui";
import { exigerSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { signalerAvis } from "./actions";

export const metadata: Metadata = { title: t.avis.titre };

type Avis = {
  id: string;
  note: number;
  commentaire: string | null;
  signale: boolean;
  masque: boolean;
  created_at: string;
  rendez_vous: { debut: string; clients: { nom: string } | null; services: { nom: string } | null } | null;
};

export default async function PageAvisSalon({ params }: { params: Promise<{ salonId: string }> }) {
  const { salonId } = await params;
  const { salon, supabase } = await exigerSalon(salonId);

  const { data } = await supabase
    .from("avis")
    .select("id, note, commentaire, signale, masque, created_at, rendez_vous(debut, clients(nom), services(nom))")
    .eq("salon_id", salon.id)
    .order("created_at", { ascending: false })
    .limit(200)
    .returns<Avis[]>();
  const avis = data ?? [];
  const visibles = avis.filter((a) => !a.masque);
  const moyenne = visibles.length ? visibles.reduce((s, a) => s + a.note, 0) / visibles.length : null;

  return (
    <>
      <EnTetePage titre={t.avis.titre} />
      {avis.length === 0 ? (
        <Vide>{t.avis.aucun}</Vide>
      ) : (
        <>
          {moyenne !== null && (
            <p className="text-lg font-semibold">
              <span className="text-marque">★</span> {t.avis.moyenne(moyenne, visibles.length)}
            </p>
          )}
          <ul className="flex flex-col gap-3">
            {avis.map((a) => (
              <li key={a.id}>
                <Carte className={`flex flex-col gap-2 p-4 sm:p-5 ${a.masque ? "opacity-60" : ""}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-lg text-marque" role="img" aria-label={`${a.note} sur 5`}>
                      {"★".repeat(a.note)}
                      <span className="text-bordure">{"★".repeat(5 - a.note)}</span>
                    </span>
                    <span className="text-sm text-attenue">
                      {formatInTimeZone(a.created_at, salon.fuseau_horaire, "d MMM yyyy", { locale: fr })}
                    </span>
                  </div>
                  <p className={a.commentaire ? "" : "text-attenue"}>{a.commentaire ?? t.avis.sansCommentaire}</p>
                  {a.rendez_vous && (
                    <p className="text-sm text-attenue">
                      {a.rendez_vous.clients?.nom} · {a.rendez_vous.services?.nom} ·{" "}
                      {formatInTimeZone(a.rendez_vous.debut, salon.fuseau_horaire, "d MMM", { locale: fr })}
                    </p>
                  )}
                  {a.masque ? (
                    <Badge>{t.avis.masque}</Badge>
                  ) : a.signale ? (
                    <div className="flex flex-col gap-2">
                      <Badge ton="marque">{t.avis.signale}</Badge>
                      <BoutonAction action={signalerAvis.bind(null, salon.id, a.id, false)} libelle={t.avis.retirerSignalement} />
                    </div>
                  ) : (
                    <BoutonAction action={signalerAvis.bind(null, salon.id, a.id, true)} libelle={t.avis.signaler} />
                  )}
                </Carte>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
