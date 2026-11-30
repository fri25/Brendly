import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { Badge } from "@/components/ui";
import { formaterPrix } from "@/lib/format";
import { t } from "@/lib/textes";

export type Paiement = {
  id: string;
  montant: number;
  devise: string;
  moyen: keyof typeof t.moyensPaiement | null;
  reference: string | null;
  statut: keyof typeof t.statutsPaiement;
  motif_refus: string | null;
  periode_debut: string | null;
  periode_fin: string | null;
  created_at: string;
};

export function HistoriquePaiements({
  paiements,
  fuseau,
  actions,
}: {
  paiements: Paiement[];
  fuseau: string;
  /** Boutons affichés sous un paiement en attente (espace super-admin). */
  actions?: (p: Paiement) => React.ReactNode;
}) {
  if (paiements.length === 0) return <p className="text-sm text-attenue">{t.abonnement.aucunPaiement}</p>;
  const date = (iso: string) => formatInTimeZone(iso, fuseau, "d MMM yyyy", { locale: fr });

  return (
    <ul className="flex flex-col divide-y divide-bordure">
      {paiements.map((p) => (
        <li key={p.id} className="flex flex-col gap-1 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">{formaterPrix(p.montant, p.devise)}</span>
            <Badge ton={p.statut === "en_attente" ? "marque" : "neutre"}>{t.statutsPaiement[p.statut]}</Badge>
          </div>
          <p className="text-sm text-attenue">
            {date(p.created_at)} · {p.moyen ? t.moyensPaiement[p.moyen] : "—"}
            {p.reference && <> · <span className="font-mono">{p.reference}</span></>}
          </p>
          {p.periode_debut && p.periode_fin && (
            <p className="text-sm">{t.abonnement.periode(date(p.periode_debut), date(p.periode_fin))}</p>
          )}
          {p.motif_refus && <p className="text-sm text-erreur">{p.motif_refus}</p>}
          {p.statut === "en_attente" && actions?.(p)}
        </li>
      ))}
    </ul>
  );
}
