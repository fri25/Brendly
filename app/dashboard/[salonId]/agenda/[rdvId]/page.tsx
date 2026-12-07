import { urlSite } from "@/lib/site";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { BoutonCopier } from "@/components/bouton-copier";
import { BoutonSupprimer } from "@/components/bouton-supprimer";
import { JournalNotifications, type LigneJournal } from "@/components/journal-notifications";
import { Badge, Carte, LienRetour } from "@/components/ui";
import { estUuid, exigerAccesSalon } from "@/lib/salon";
import { formaterTelephone } from "@/lib/telephone";
import { lienWhatsAppRdv } from "@/lib/whatsapp-rdv";
import { BoutonWhatsApp } from "@/components/bouton-whatsapp";
import { t } from "@/lib/textes";
import { changerStatut, deplacerRdvSalon, noterWhatsApp } from "../actions";
import { BoutonAction } from "@/components/bouton-action";
import { FormulaireDeplacement } from "../formulaires";

export const metadata: Metadata = { title: t.agenda.detail };

type Rdv = {
  id: string;
  debut: string;
  fin: string;
  statut: keyof typeof t.statuts;
  origine: "en_ligne" | "salon";
  coiffeur_id: string;
  token_public: string;
  code_court: string;
  clients: { nom: string; telephone: string; email: string | null } | null;
  services: { nom: string } | null;
  coiffeurs: { nom: string } | null;
};

export default async function PageRdv({ params }: { params: Promise<{ salonId: string; rdvId: string }> }) {
  const { salonId, rdvId } = await params;
  if (!estUuid(rdvId)) notFound();
  const { salon, supabase, role, coiffeurId } = await exigerAccesSalon(salonId);
  const estCoiffeur = role === "coiffeur";

  let requeteRdv = supabase
    .from("rendez_vous")
    .select("id, debut, fin, statut, origine, coiffeur_id, token_public, code_court, clients(nom, telephone, email), services(nom), coiffeurs(nom)")
    .eq("id", rdvId)
    .eq("salon_id", salon.id);
  // Un coiffeur n'ouvre que ses rendez-vous (filtre explicite, en plus de la RLS).
  if (estCoiffeur) requeteRdv = requeteRdv.eq("coiffeur_id", coiffeurId);

  const [{ data: rdv }, { data: coiffeurs }, { data: journal }, { data: lieu }] = await Promise.all([
    requeteRdv.maybeSingle<Rdv>(),
    estCoiffeur
      ? Promise.resolve({ data: [] })
      : supabase.from("coiffeurs").select("id, nom").eq("salon_id", salon.id).eq("actif", true).order("nom"),
    // Le journal des SMS n'est lisible que par le propriétaire.
    estCoiffeur
      ? Promise.resolve({ data: [] as LigneJournal[] })
      : supabase
          .from("notifications")
          .select("id, canal, type, destinataire, statut, contenu, erreur, created_at")
          .eq("salon_id", salon.id)
          .eq("rendez_vous_id", rdvId)
          .order("created_at", { ascending: false })
          .returns<LigneJournal[]>(),
    supabase.from("salons").select("adresse, ville").eq("id", salon.id).single<{ adresse: string | null; ville: string | null }>(),
  ]);
  if (!rdv) notFound();

  const fuseau = salon.fuseau_horaire;
  const jour = formatInTimeZone(rdv.debut, fuseau, "yyyy-MM-dd");
  const actif = rdv.statut === "en_attente" || rdv.statut === "confirme";
  // Avant l'heure, « Terminé » et « Absent » seraient des clics malheureux : on ne les montre pas.
  const commence = new Date(rdv.debut) <= new Date();
  const statut = (cible: "confirme" | "termine" | "absent" | "annule") => changerStatut.bind(null, salon.id, rdv.id, cible);
  const lienClient = `${urlSite()}/${salon.slug}/rdv/${rdv.token_public}`;
  const ta = t.agenda;
  const tw = ta.whatsapp;

  // WhatsApp (propriétaire seulement) : message selon le statut, et trace de ce qui est déjà parti.
  const infosSalon = { ...salon, adresse: lieu?.adresse ?? null, ville: lieu?.ville ?? null };
  const dejaEnvoye = (type: string) => (journal ?? []).some((n) => n.type === type && n.statut === "envoye");
  const aVenir = new Date(rdv.fin) > new Date();
  const whatsapp = (type: "demande" | "confirmation" | "rappel") => {
    const href = !estCoiffeur && aVenir ? lienWhatsAppRdv(rdv, infosSalon, type) : null;
    return href ? { href, noter: noterWhatsApp.bind(null, salon.id, rdv.id, type) } : null;
  };
  const waStatut = rdv.statut === "en_attente" ? whatsapp("demande") : rdv.statut === "confirme" ? whatsapp("rappel") : null;
  // Juste après la confirmation : proposer d'emblée le message au client, tant qu'il n'est pas parti.
  const waConfirmation = rdv.statut === "confirme" && !dejaEnvoye("confirmation") ? whatsapp("confirmation") : null;

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <LienRetour href={`/dashboard/${salon.id}/agenda?date=${jour}`} />

      <Carte className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold">{rdv.services?.nom}</h1>
          <span className="flex gap-1">
            <Badge ton="marque">{t.statuts[rdv.statut]}</Badge>
            {rdv.origine === "en_ligne" && <Badge>{ta.enLigne}</Badge>}
            {!estCoiffeur && dejaEnvoye("rappel") && <Badge>✓ {tw.rappelEnvoye}</Badge>}
          </span>
        </div>
        <p className="capitalize">{formatInTimeZone(rdv.debut, fuseau, "EEEE d MMMM yyyy", { locale: fr })}</p>
        <p className="text-2xl font-bold">
          {formatInTimeZone(rdv.debut, fuseau, "HH:mm")} – {formatInTimeZone(rdv.fin, fuseau, "HH:mm")}
        </p>
        <p className="text-attenue">
          {ta.coiffeur} : {rdv.coiffeurs?.nom}
        </p>
        <div className="flex flex-col gap-0.5 rounded-xl bg-fond px-4 py-3">
          <span className="font-medium">{rdv.clients?.nom}</span>
          {rdv.clients?.telephone && (
            <a href={`tel:${rdv.clients.telephone}`} className="text-sm font-semibold text-accent hover:underline">
              {formaterTelephone(rdv.clients.telephone)}
            </a>
          )}
          {rdv.clients?.email && <span className="text-sm text-attenue">{rdv.clients.email}</span>}
        </div>
        {actif && !estCoiffeur && (
          // Lien du client (annuler, déplacer) : à lui renvoyer en un geste plutôt qu'à recopier.
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">{ta.lienClient}</p>
            <div className="flex flex-wrap gap-2">
              <BoutonCopier texte={lienClient} libelle={t.acces.copier} libelleCopie={t.acces.copie} className="flex-1" />
              {waStatut && (
                <BoutonWhatsApp href={waStatut.href} noter={waStatut.noter} libelle={tw[rdv.statut === "en_attente" ? "demande" : "rappel"]} className="flex-1" />
              )}
            </div>
            {rdv.clients?.telephone && !waStatut && aVenir && <p className="text-xs text-attenue">{tw.sansNumero}</p>}
          </div>
        )}
      </Carte>

      {waConfirmation && (
        <Carte className="flex flex-col gap-3 border-[#1fa855]/50">
          <h2 className="text-lg font-bold">{tw.prevenirTitre}</h2>
          <p className="text-sm text-attenue">{tw.prevenirTexte}</p>
          <BoutonWhatsApp href={waConfirmation.href} noter={waConfirmation.noter} libelle={tw.confirmation} variante="plein" />
        </Carte>
      )}

      <div className="grid grid-cols-2 gap-3">
        {rdv.statut === "en_attente" && !estCoiffeur && <BoutonAction action={statut("confirme")} libelle={ta.confirmer} variante="plein" />}
        {rdv.statut === "confirme" && commence && (
          <>
            <BoutonAction action={statut("termine")} libelle={ta.terminer} variante="plein" />
            <BoutonAction action={statut("absent")} libelle={ta.absent} />
          </>
        )}
        {(rdv.statut === "termine" || rdv.statut === "absent") && !estCoiffeur && <BoutonAction action={statut("confirme")} libelle={ta.retablir} />}
      </div>

      {actif && !estCoiffeur && (
        <>
          <Carte className="flex flex-col gap-4">
            <h2 className="text-lg font-bold">{ta.deplacer}</h2>
            <FormulaireDeplacement
              action={deplacerRdvSalon.bind(null, salon.id, rdv.id)}
              coiffeurs={coiffeurs ?? []}
              coiffeurId={rdv.coiffeur_id}
              date={jour}
              heure={formatInTimeZone(rdv.debut, fuseau, "HH:mm")}
            />
          </Carte>
          <BoutonSupprimer action={statut("annule")} libelle={ta.annuler} confirmation={ta.confirmerAnnulation} />
        </>
      )}

      {!estCoiffeur && (
        <Carte className="flex flex-col gap-2">
          <h2 className="text-lg font-bold">{ta.notifications}</h2>
          <JournalNotifications lignes={journal ?? []} fuseau={fuseau} />
        </Carte>
      )}
    </div>
  );
}
