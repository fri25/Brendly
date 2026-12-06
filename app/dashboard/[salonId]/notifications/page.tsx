import type { Metadata } from "next";
import { JournalNotifications, type LigneJournal } from "@/components/journal-notifications";
import { Carte, EnTetePage } from "@/components/ui";
import { exigerSalon } from "@/lib/salon";
import { formaterTelephone } from "@/lib/telephone";
import { t } from "@/lib/textes";
import { enregistrerReglagesNotifications } from "./actions";
import { ReglagesNotifications } from "./reglages";

export const metadata: Metadata = { title: t.notifications.titre };

export default async function PageNotifications({ params }: { params: Promise<{ salonId: string }> }) {
  const { salonId } = await params;
  const { salon, supabase } = await exigerSalon(salonId);

  const [{ data: reglages }, { data: journal }] = await Promise.all([
    supabase.from("salons").select("telephone, delai_rappel_h, notifier_salon_sms").eq("id", salon.id).single(),
    supabase
      .from("notifications")
      .select("id, canal, type, destinataire, statut, contenu, erreur, created_at")
      .eq("salon_id", salon.id)
      .order("created_at", { ascending: false })
      .limit(100)
      .returns<LigneJournal[]>(),
  ]);
  const modeJournal = (process.env.SMS_FOURNISSEUR || "journal") === "journal";

  return (
    <>
      <EnTetePage titre={t.notifications.titre} />
      {modeJournal && (
        <p role="status" className="rounded-xl border border-bordure bg-surface px-4 py-3 text-sm text-attenue">
          {t.notifications.modeJournal}
        </p>
      )}

      <Carte className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-bold">{t.notifications.reglages}</h2>
          <p className="text-sm text-attenue">{t.notifications.numeroSalon(reglages?.telephone ? formaterTelephone(reglages.telephone) : null)}</p>
        </div>
        <ReglagesNotifications
          action={enregistrerReglagesNotifications.bind(null, salon.id)}
          delaiRappelH={reglages?.delai_rappel_h ?? 24}
          notifierSalonSms={reglages?.notifier_salon_sms ?? true}
        />
      </Carte>

      <Carte className="flex flex-col gap-2">
        <h2 className="text-lg font-bold">{t.notifications.journal}</h2>
        <JournalNotifications lignes={journal ?? []} fuseau={salon.fuseau_horaire} />
      </Carte>
    </>
  );
}
