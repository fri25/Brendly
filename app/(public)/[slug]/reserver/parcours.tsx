"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { ChoixCreneau, type CreneauApi } from "@/components/choix-creneau";
import { Alerte, Bouton, CaseACocher, Champ } from "@/components/ui";
import { formaterDuree, formaterPrix } from "@/lib/format";
import { formaterTelephone, lienWhatsApp } from "@/lib/telephone";
import { t } from "@/lib/textes";
import type { Vitrine } from "@/lib/vitrine";

const tp = t.parcours;

/** Étape du parcours : résumé une fois validée, contenu tant qu'elle est en cours. */
function Etape({
  numero,
  titre,
  resume,
  ouverte,
  onModifier,
  children,
}: {
  numero: number;
  titre: string;
  resume?: ReactNode;
  ouverte: boolean;
  onModifier?: () => void;
  children?: ReactNode;
}) {
  return (
    <section
      className={`flex flex-col gap-3 rounded-2xl border bg-surface p-4 ${ouverte ? "border-marque/40 shadow-sm" : "border-bordure"}`}
      aria-current={ouverte ? "step" : undefined}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 font-display text-lg">
          <span
            className={`flex size-7 items-center justify-center rounded-full font-sans text-sm font-semibold ${ouverte ? "bg-marque text-white" : "bg-sable text-attenue"}`}
          >
            {numero}
          </span>
          {titre}
        </h2>
        {!ouverte && resume && onModifier && (
          <button type="button" onClick={onModifier} className="text-sm font-semibold text-accent hover:underline">
            {tp.modifier}
          </button>
        )}
      </div>
      {ouverte ? children : resume && <div className="text-sm text-attenue">{resume}</div>}
    </section>
  );
}

export function ParcoursReservation({
  vitrine,
  aujourdhui,
  serviceInitial,
  modeleInitial,
}: {
  vitrine: Vitrine;
  aujourdhui: string;
  serviceInitial: string | null;
  modeleInitial: string | null;
}) {
  const { salon, services, coiffeurs, coiffeursParService, modeles } = vitrine;
  const router = useRouter();

  const modeleDepart = modeles.find((m) => m.id === modeleInitial && m.service_id) ?? null;
  const serviceDepart = modeleDepart?.service_id ?? (services.some((s) => s.id === serviceInitial) ? serviceInitial : null);

  const [serviceId, setServiceId] = useState<string | null>(serviceDepart);
  const [modeleId, setModeleId] = useState<string | null>(modeleDepart?.id ?? null);
  // undefined = pas encore choisi ; null = sans préférence
  const [coiffeurId, setCoiffeurId] = useState<string | null | undefined>(undefined);
  const [creneau, setCreneau] = useState<CreneauApi | null>(null);
  // Jour du dernier créneau choisi : on y revient si le créneau est pris entre-temps
  // ou si le client clique sur « Modifier » (l'étape 3 est recréée à chaque ouverture).
  const [jourChoisi, setJourChoisi] = useState<string | null>(null);
  const [etape, setEtape] = useState(serviceDepart ? 2 : 1);
  const [version, setVersion] = useState(0);
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [erreurs, setErreurs] = useState<Record<string, string>>({});

  const service = services.find((s) => s.id === serviceId) ?? null;
  const modele = modeles.find((m) => m.id === modeleId) ?? null;
  const reservables = services.filter((s) => coiffeursParService[s.id]?.length);
  const eligibles = coiffeurs.filter((c) => serviceId && coiffeursParService[serviceId]?.includes(c.id));
  const prix = modele?.prix ?? service?.prix ?? null;
  const duree = modele?.duree_min ?? service?.duree_min ?? null;
  const nomCoiffeur = (id: string | null | undefined) => coiffeurs.find((c) => c.id === id)?.nom ?? tp.sansPreference;
  const heure = (iso: string) => formatInTimeZone(iso, salon.fuseau_horaire, "EEEE d MMMM 'à' HH:mm", { locale: fr });

  function choisirService(id: string) {
    setServiceId(id);
    setModeleId(null);
    setCoiffeurId(undefined);
    setCreneau(null);
    setEtape(2);
  }

  function choisirCoiffeur(id: string | null) {
    setCoiffeurId(id);
    setCreneau(null);
    setEtape(3);
  }

  async function envoyer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!creneau) return;
    const f = new FormData(e.currentTarget);
    setEnvoi(true);
    setMessage(null);
    setErreurs({});
    try {
      const reponse = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: salon.slug,
          serviceId: modele ? null : serviceId,
          modeleId,
          // « Sans préférence » : null, le serveur attribue un coiffeur libre au moment de la réservation.
          coiffeurId: coiffeurId ?? null,
          debut: creneau.debut,
          nom: f.get("nom"),
          telephone: f.get("telephone"),
          email: f.get("email") || undefined,
          consentementSms: f.get("consentement") !== null,
        }),
      });
      const corps = await reponse.json();
      if (reponse.ok) {
        router.push(`/${salon.slug}/rdv/${corps.token}`);
        return;
      }
      if (reponse.status === 409) {
        // Créneau pris entre-temps : retour au choix de l'heure avec une liste à jour.
        setCreneau(null);
        setVersion((v) => v + 1);
        setEtape(3);
      }
      setErreurs(corps.erreurs ?? {});
      setMessage(corps.erreur ?? t.commun.erreur);
    } catch {
      setMessage(t.commun.erreur);
    }
    setEnvoi(false);
  }

  const requete: Record<string, string> = modeleId ? { modele: modeleId } : serviceId ? { service: serviceId } : {};
  if (coiffeurId) requete.coiffeur = coiffeurId;

  return (
    <div className="flex flex-col gap-3">
      {message && etape !== 4 && <Alerte type="erreur">{message}</Alerte>}

      <Etape
        numero={1}
        titre={tp.etapePrestation}
        ouverte={etape === 1}
        onModifier={() => setEtape(1)}
        resume={
          service && (
            <>
              <span className="font-medium text-texte">{modele ? modele.titre : service.nom}</span>
              {" · "}
              {[formaterDuree(duree), formaterPrix(prix, salon.devise)].filter(Boolean).join(" · ")}
            </>
          )
        }
      >
        {reservables.length === 0 ? (
          // Salon pas encore configuré pour la réservation en ligne : on oriente vers le contact direct.
          <div className="flex flex-col gap-3 text-sm">
            <p className="text-attenue">{t.vitrine.pasDeReservation}</p>
            {salon.telephone && (
              <a href={`tel:${salon.telephone}`} className="font-semibold text-accent hover:underline">
                {t.vitrine.actionAppeler} · {formaterTelephone(salon.telephone)}
              </a>
            )}
            {salon.whatsapp && (
              <a
                href={lienWhatsApp(salon.whatsapp, t.vitrine.messageWhatsApp(salon.nom))}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-accent hover:underline"
              >
                {t.vitrine.actionWhatsApp} · {formaterTelephone(salon.whatsapp)}
              </a>
            )}
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {reservables.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => choisirService(s.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-bordure px-4 py-3 text-left hover:border-marque"
                >
                  <span className="flex flex-col">
                    <span className="font-medium">{s.nom}</span>
                    <span className="text-sm text-attenue">{formaterDuree(s.duree_min)}</span>
                  </span>
                  <span className="shrink-0 font-semibold">{formaterPrix(s.prix, salon.devise)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Etape>

      {etape >= 2 && (
        <Etape
          numero={2}
          titre={tp.etapeCoiffeur}
          ouverte={etape === 2}
          onModifier={() => setEtape(2)}
          resume={coiffeurId !== undefined && nomCoiffeur(coiffeurId)}
        >
          {eligibles.length === 0 ? (
            <p className="text-sm text-attenue">{tp.aucunCoiffeur}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {[{ id: null, nom: tp.sansPreference, aide: tp.sansPreferenceAide }, ...eligibles.map((c) => ({ id: c.id, nom: c.nom, aide: c.specialites.join(" · ") }))].map((c) => (
                <li key={c.id ?? "sans"}>
                  <button
                    type="button"
                    onClick={() => choisirCoiffeur(c.id)}
                    className="flex w-full flex-col rounded-xl border border-bordure px-4 py-3 text-left hover:border-marque"
                  >
                    <span className="font-medium">{c.nom}</span>
                    {c.aide && <span className="text-sm text-attenue">{c.aide}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Etape>
      )}

      {etape >= 3 && (
        <Etape
          numero={3}
          titre={tp.etapeCreneau}
          ouverte={etape === 3}
          onModifier={() => setEtape(3)}
          resume={creneau && <span className="first-letter:uppercase">{heure(creneau.debut)}</span>}
        >
          <ChoixCreneau
            slug={salon.slug}
            fuseau={salon.fuseau_horaire}
            aujourdhui={aujourdhui}
            joursMax={salon.delai_max_reservation_j}
            requete={requete}
            choisi={creneau?.debut ?? null}
            onChangerDate={() => setCreneau(null)}
            onChoisir={(c) => {
              setCreneau(c);
              setJourChoisi(formatInTimeZone(c.debut, salon.fuseau_horaire, "yyyy-MM-dd"));
              setMessage(null);
              setEtape(4);
            }}
            version={version}
            dateInitiale={jourChoisi}
          />
        </Etape>
      )}

      {etape === 4 && creneau && (
        <Etape numero={4} titre={tp.etapeCoordonnees} ouverte>
          <div className="flex flex-col gap-1 rounded-xl bg-sable px-4 py-3 text-sm">
            <span className="flex justify-between gap-3">
              <span className="font-display text-base">{modele ? modele.titre : service?.nom}</span>
              <span className="shrink-0 font-semibold">{formaterPrix(prix, salon.devise)}</span>
            </span>
            <span className="first-letter:uppercase">
              {heure(creneau.debut)}
              {coiffeurId && ` ${tp.avec} ${nomCoiffeur(coiffeurId)}`}
            </span>
          </div>
          <form onSubmit={envoyer} className="flex flex-col gap-4" noValidate>
            {message && <Alerte type="erreur">{message}</Alerte>}
            <Champ label={tp.nom} name="nom" autoComplete="name" required erreur={erreurs.nom} />
            <Champ
              label={tp.telephone}
              name="telephone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              aide={tp.telephoneAide}
              erreur={erreurs.telephone}
            />
            <Champ label={tp.email} name="email" type="email" inputMode="email" autoComplete="email" erreur={erreurs.email} />
            {/* Consentement actif : jamais pré-coché. */}
            <CaseACocher label={tp.consentement} name="consentement" />
            {/* Règle d'annulation connue AVANT de confirmer. */}
            <p className="text-sm text-attenue">{t.rdvClient.delai(salon.delai_annulation_h)}</p>
            <Bouton type="submit" disabled={envoi} className="rounded-full">
              {envoi ? t.commun.enCours : tp.confirmer}
            </Bouton>
          </form>
        </Etape>
      )}
    </div>
  );
}
