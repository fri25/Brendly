import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { BoutonCopier } from "@/components/bouton-copier";
import { BoutonSupprimer } from "@/components/bouton-supprimer";
import { CadreSalon } from "@/components/cadre-salon";
import { EnTeteSalon } from "@/components/entete-salon";
import { IconeCalendrier, IconeItineraire, IconePartager, IconeTelephone, IconeWhatsApp } from "@/components/icones";
import { Alerte, Badge } from "@/components/ui";
import { lienGoogleAgenda } from "@/lib/calendrier";
import { urlApp } from "@/lib/notifications";
import { rdvParToken } from "@/lib/reservation";
import { creerClientAdmin } from "@/lib/supabase/admin";
import { formaterTelephone, lienWhatsApp } from "@/lib/telephone";
import { t } from "@/lib/textes";
import { annulerRdv, deplacerRdv } from "./actions";
import { Deplacement } from "./deplacement";

// Lien personnel : jamais indexé par les moteurs de recherche.
export const metadata: Metadata = { title: t.rdvClient.titre, robots: { index: false, follow: false } };

type Props = { params: Promise<{ slug: string; token: string }>; searchParams: Promise<{ nouveau?: string }> };

const lienClasse =
  "flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition hover:bg-sable [&>svg]:shrink-0 [&>svg]:text-accent";

export default async function PageRdvClient({ params, searchParams }: Props) {
  const [{ slug, token }, { nouveau }] = await Promise.all([params, searchParams]);
  await connection();
  const maintenant = new Date();
  const rdv = await rdvParToken(creerClientAdmin(), slug, token, maintenant);
  if (!rdv) notFound();

  const tr = t.rdvClient;
  const fuseau = rdv.salon.fuseau_horaire;
  const actif = rdv.statut === "confirme" || rdv.statut === "en_attente";
  const passe = new Date(rdv.debut) < maintenant;
  const annonce =
    rdv.statut === "annule" ? tr.annule
    : passe ? tr.passe
    : rdv.statut === "en_attente" ? tr.enAttente
    // « Confirmé » n'est annoncé qu'à l'arrivée depuis la réservation ; ensuite, le badge suffit.
    : rdv.statut === "confirme" && nouveau === "1" ? tr.confirme
    : null;

  const jour = formatInTimeZone(rdv.debut, fuseau, "EEEE d MMMM yyyy", { locale: fr });
  const heures = `${formatInTimeZone(rdv.debut, fuseau, "HH:mm")} – ${formatInTimeZone(rdv.fin, fuseau, "HH:mm")}`;
  const lieu = [rdv.salon.adresse, rdv.salon.ville].filter(Boolean).join(", ");
  const lienPage = `${urlApp()}/${slug}/rdv/${token}`;
  const evenement = {
    uid: token,
    debut: rdv.debut,
    fin: rdv.fin,
    titre: `${rdv.service} · ${rdv.salon.nom}`,
    lieu: lieu || null,
    description: `Avec ${rdv.coiffeur}.`,
    url: lienPage,
  };
  const quand = `le ${formatInTimeZone(rdv.debut, fuseau, "EEEE d MMMM 'à' HH:mm", { locale: fr })}`;

  return (
    <CadreSalon couleur={rdv.salon.couleur}>
      <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-5 py-6">
        <EnTeteSalon nom={rdv.salon.nom} slug={rdv.salon.slug} logo={rdv.salon.logo_url} />

        {annonce && <Alerte type={rdv.statut === "annule" ? "erreur" : "succes"}>{annonce}</Alerte>}

        {/* Juste après la réservation : sans SMS ni email, ce lien est le seul moyen de gérer le rendez-vous. */}
        {nouveau === "1" && actif && !passe && (
          <section className="flex flex-col gap-3 rounded-2xl border-2 border-marque/40 bg-marque/5 p-5">
            <h2 className="font-display text-xl">{tr.garderTitre}</h2>
            <p className="text-sm">{tr.garderTexte}</p>
            <a
              href={lienWhatsApp("", tr.messagePartage(rdv.service, rdv.salon.nom, quand, lienPage))}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-marque px-5 font-semibold text-white transition hover:bg-marque-fonce"
            >
              <IconeWhatsApp />
              {tr.garderWhatsApp}
            </a>
            <BoutonCopier texte={lienPage} libelle={tr.copierLien} libelleCopie={tr.lienCopie} className="h-12 rounded-full" />
          </section>
        )}

        {/* Le rendez-vous, façon carte d'invitation */}
        <article className="overflow-hidden rounded-3xl border border-bordure bg-surface">
          <div className="flex flex-col gap-1 bg-sable px-6 pt-6 pb-5">
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">{tr.titre}</p>
              <Badge ton="marque">{t.statuts[rdv.statut]}</Badge>
            </div>
            <h1 className="font-display text-3xl leading-tight">{rdv.service}</h1>
            <p className="text-attenue">
              {t.parcours.avec} {rdv.coiffeur}
            </p>
          </div>
          <div className="flex flex-col gap-1 px-6 py-5">
            <p className="first-letter:uppercase">{jour}</p>
            <p className={`font-display text-4xl ${rdv.statut === "annule" ? "text-attenue line-through" : ""}`}>{heures}</p>
            {lieu && <p className="mt-2 text-sm text-attenue">{lieu}</p>}
          </div>
        </article>

        {actif && !passe && (
          <nav aria-label={tr.gerer} className="-mx-3 flex flex-col">
            <a className={lienClasse} href={`/${slug}/rdv/${token}/calendrier`}>
              <IconeCalendrier />
              {tr.ajouterAgenda} · {tr.agendaFichier}
            </a>
            <a className={lienClasse} href={lienGoogleAgenda(evenement)} target="_blank" rel="noopener noreferrer">
              <IconeCalendrier />
              {tr.ajouterAgenda} · {tr.agendaGoogle}
            </a>
            {/* wa.me sans numéro : WhatsApp propose de choisir le destinataire. */}
            <a
              className={lienClasse}
              href={lienWhatsApp("", tr.messagePartage(rdv.service, rdv.salon.nom, quand, lienPage))}
              target="_blank"
              rel="noopener noreferrer"
            >
              <IconePartager />
              {tr.partager}
            </a>
            {lieu && (
              <a
                className={lienClasse}
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${rdv.salon.nom}, ${lieu}, Bénin`)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <IconeItineraire />
                {t.vitrine.actionItineraire}
              </a>
            )}
            {rdv.salon.whatsapp && (
              <a className={lienClasse} href={lienWhatsApp(rdv.salon.whatsapp)} target="_blank" rel="noopener noreferrer">
                <IconeWhatsApp />
                {t.vitrine.actionWhatsApp} · {formaterTelephone(rdv.salon.whatsapp)}
              </a>
            )}
            {rdv.salon.telephone && (
              <a className={lienClasse} href={`tel:${rdv.salon.telephone}`}>
                <IconeTelephone />
                {t.vitrine.actionAppeler} · {formaterTelephone(rdv.salon.telephone)}
              </a>
            )}
          </nav>
        )}

        {actif && !passe && (
          <section className="flex flex-col gap-3 border-t border-bordure pt-6">
            <p className="text-sm text-attenue">{tr.conserverLien}</p>
            {rdv.modifiable ? (
              <>
                <p className="text-sm text-attenue">{tr.delai(rdv.delaiAnnulationH)}</p>
                {rdv.reservable && (
                  <Deplacement
                    action={deplacerRdv.bind(null, slug, token)}
                    slug={slug}
                    token={token}
                    fuseau={fuseau}
                    aujourdhui={formatInTimeZone(maintenant, fuseau, "yyyy-MM-dd")}
                    joursMax={rdv.delaiMaxJ}
                  />
                )}
                <BoutonSupprimer
                  action={annulerRdv.bind(null, slug, token)}
                  libelle={tr.annuler}
                  confirmation={tr.confirmerAnnulation}
                />
              </>
            ) : (
              <Alerte type="erreur">{tr.tropTard}</Alerte>
            )}
          </section>
        )}
      </main>
    </CadreSalon>
  );
}
