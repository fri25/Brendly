import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { Badge } from "@/components/ui";
import { t } from "@/lib/textes";

export type LigneJournal = {
  id: string;
  canal: keyof typeof t.notifications.canaux;
  type: keyof typeof t.notifications.types;
  destinataire: keyof typeof t.notifications.destinataires;
  statut: keyof typeof t.notifications.statuts;
  contenu: string | null;
  erreur: string | null;
  created_at: string;
};

/** Journal des notifications (F7.5) : ce qui est parti, ce qui a échoué, et pourquoi rien n'est parti. */
export function JournalNotifications({ lignes, fuseau }: { lignes: LigneJournal[]; fuseau: string }) {
  const tn = t.notifications;
  if (lignes.length === 0) return <p className="text-sm text-attenue">{tn.aucune}</p>;

  return (
    <ul className="flex flex-col divide-y divide-bordure">
      {lignes.map((n) => (
        <li key={n.id} className="flex flex-col gap-1 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
              {tn.types[n.type]}
              <span className="text-attenue">→ {tn.destinataires[n.destinataire]}</span>
            </span>
            <span className="flex items-center gap-2">
              <Badge>{tn.canaux[n.canal]}</Badge>
              <Badge ton={n.statut === "echec" ? "marque" : "neutre"}>
                {n.canal === "whatsapp_manuel" && n.statut === "envoye" ? tn.ouvertWhatsApp : tn.statuts[n.statut]}
              </Badge>
              <span className="text-xs text-attenue">
                {formatInTimeZone(n.created_at, fuseau, "d MMM HH:mm", { locale: fr })}
              </span>
            </span>
          </div>
          {n.contenu && <p className="rounded-lg bg-fond px-3 py-2 text-sm">{n.contenu}</p>}
          {n.erreur && <p className="text-xs text-attenue">{n.erreur}</p>}
        </li>
      ))}
    </ul>
  );
}
