"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { ChoixCreneau, nbJoursBande, prechargerCreneaux, urlOuverture, type CreneauApi } from "@/components/choix-creneau";
import { IconeCoche, IconeGroupe, IconeHorloge } from "@/components/icones";
import { Alerte, Bouton, CaseACocher, Champ } from "@/components/ui";
import { formaterDuree, formaterPrix } from "@/lib/format";
import { urlPhoto } from "@/lib/photos";
import { formaterTelephone, lienWhatsApp } from "@/lib/telephone";
import { t } from "@/lib/textes";
import { grouperParCategorie } from "@/lib/categories";
import type { Vitrine } from "@/lib/vitrine";

const tp = t.parcours;
const NB_ETAPES = 4;

/** Barre d'avancement : un segment par étape, rempli jusqu'à l'étape en cours. */
function Progression({ etape }: { etape: number }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium text-attenue">{tp.progression(etape, NB_ETAPES)}</p>
      <div className="flex gap-1.5" aria-hidden>
        {Array.from({ length: NB_ETAPES }, (_, i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${i < etape ? "bg-marque" : "bg-bordure"}`} />
        ))}
      </div>
    </div>
  );
}

type EtatEtape = "faite" | "ouverte" | "a-venir";

/**
 * Une étape du parcours. Faite : son résumé et « Modifier ». Ouverte : son contenu.
 * À venir : seulement son titre, pour que le client voie tout le chemin dès le départ.
 */
function Etape({
  numero,
  titre,
  etat,
  resume,
  onModifier,
  children,
}: {
  numero: number;
  titre: string;
  etat: EtatEtape;
  resume?: ReactNode;
  onModifier?: () => void;
  children?: ReactNode;
}) {
  const pastille = {
    faite: "bg-marque/10 text-accent",
    ouverte: "bg-marque text-white",
    "a-venir": "bg-sable text-attenue",
  }[etat];

  return (
    <section
      aria-current={etat === "ouverte" ? "step" : undefined}
      className={`flex flex-col rounded-2xl border bg-surface transition ${
        etat === "ouverte" ? "gap-4 border-marque/40 p-5 shadow-sm sm:p-6" : "border-bordure px-5 py-4 sm:px-6"
      } ${etat === "a-venir" ? "opacity-60" : ""}`}
    >
      <div className="flex items-center gap-3">
        <span className={`flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${pastille}`}>
          {etat === "faite" ? <IconeCoche width={16} height={16} strokeWidth={2.4} /> : numero}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className={etat === "faite" ? "text-xs font-semibold uppercase tracking-wide text-attenue" : "font-display text-lg leading-tight"}>
            {titre}
          </h2>
          {etat === "faite" && resume && <div className="truncate text-sm text-texte">{resume}</div>}
        </div>
        {etat === "faite" && onModifier && (
          <button
            type="button"
            onClick={onModifier}
            className="shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold text-accent hover:bg-marque/10"
          >
            {tp.modifier}
          </button>
        )}
      </div>
      {etat === "ouverte" && children}
    </section>
  );
}

/** Pastille ronde : photo du coiffeur, sinon son initiale (ou une icône pour « sans préférence »). */
function Avatar({ nom, photo, sansPreference = false }: { nom: string; photo?: string | null; sansPreference?: boolean }) {
  const url = urlPhoto(photo);
  if (url) {
    return <Image src={url} alt="" width={44} height={44} sizes="44px" className="size-11 shrink-0 rounded-full object-cover" />;
  }
  return (
    <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-sable font-display text-lg text-accent">
      {sansPreference ? <IconeGroupe /> : nom.slice(0, 1).toUpperCase()}
    </span>
  );
}

const styleChoix =
  "flex w-full items-center gap-3 rounded-xl border border-bordure bg-surface px-4 py-3 text-left transition hover:border-marque hover:bg-marque/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marque/40";

/** Ce que le client a choisi jusqu'ici. Colonne latérale sur grand écran, en tête de l'étape 4 sur mobile. */
function Recapitulatif({
  prestation,
  duree,
  prix,
  coiffeur,
  quand,
}: {
  prestation: string | null;
  duree: string | null;
  prix: string | null;
  coiffeur: string | null;
  quand: string | null;
}) {
  const lignes: [string, string | null][] = [
    [tp.etapePrestation, prestation],
    [tp.duree, duree],
    [tp.etapeCoiffeur, coiffeur],
    [tp.etapeCreneau, quand],
  ];
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-bordure bg-surface p-5 shadow-sm">
      <h2 className="font-display text-lg">{tp.recapitulatif}</h2>
      <dl className="flex flex-col gap-3 text-sm">
        {lignes.map(([libelle, valeur]) => (
          <div key={libelle} className="flex flex-col gap-0.5">
            <dt className="text-xs font-semibold uppercase tracking-wide text-attenue">{libelle}</dt>
            <dd className={valeur ? "font-medium first-letter:uppercase" : "text-attenue"}>{valeur ?? tp.aChoisir}</dd>
          </div>
        ))}
      </dl>
      <div className="flex items-baseline justify-between gap-3 border-t border-bordure pt-4">
        <span className="text-sm font-medium text-attenue">{tp.prix}</span>
        <span className="text-xl font-bold">{prix ?? "—"}</span>
      </div>
    </div>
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
  // Créneau plus proche que le délai d'annulation : le client doit le savoir avant de confirmer.
  const [nonModifiable, setNonModifiable] = useState(false);

  const service = services.find((s) => s.id === serviceId) ?? null;
  const modele = modeles.find((m) => m.id === modeleId) ?? null;
  // Sans horaires d'ouverture, aucun créneau possible (lib/creneaux.ts) : on oriente vers le contact direct.
  const reservables = vitrine.horaires.length ? services.filter((s) => coiffeursParService[s.id]?.length) : [];
  const categories = grouperParCategorie(reservables, salon.ordre_categories, t.services.sansCategorie);
  const eligibles = coiffeurs.filter((c) => serviceId && coiffeursParService[serviceId]?.includes(c.id));
  const prix = modele?.prix ?? service?.prix ?? null;
  const duree = modele?.duree_min ?? service?.duree_min ?? null;
  const nomCoiffeur = (id: string | null | undefined) => coiffeurs.find((c) => c.id === id)?.nom ?? tp.sansPreference;
  const heure = (iso: string) => formatInTimeZone(iso, salon.fuseau_horaire, "EEEE d MMMM 'à' HH:mm", { locale: fr });

  const etat = (n: number): EtatEtape => (n === etape ? "ouverte" : n < etape ? "faite" : "a-venir");
  const nomPrestation = service ? (modele ? modele.titre : service.nom) : null;
  const recap = {
    prestation: nomPrestation,
    duree: duree ? formaterDuree(duree) : null,
    prix: service ? formaterPrix(prix, salon.devise) : null,
    coiffeur: coiffeurId !== undefined ? nomCoiffeur(coiffeurId) : null,
    quand: creneau ? heure(creneau.debut) : null,
  };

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
        // « nouveau » : la page du rendez-vous affiche le bandeau de confirmation une seule fois.
        router.push(`/${salon.slug}/rdv/${corps.token}?nouveau=1`);
        return;
      }
      if (reponse.status === 409) {
        // Créneau pris entre-temps : retour au choix de l'heure avec une liste à jour.
        setCreneau(null);
        setVersion((v) => v + 1);
        setEtape(3);
      }
      const champs: Record<string, string> = corps.erreurs ?? {};
      setErreurs(champs);
      if (Object.keys(champs).length > 0) {
        // Erreurs sous les champs : pas de message général en plus, on amène le client au premier champ fautif.
        const premier = ["nom", "telephone", "email"].find((n) => champs[n]);
        if (premier) requestAnimationFrame(() => document.getElementsByName(premier)[0]?.focus());
      } else {
        setMessage(corps.erreur ?? t.commun.erreur);
      }
    } catch {
      setMessage(t.commun.erreur);
    }
    setEnvoi(false);
  }

  const requete: Record<string, string> = modeleId ? { modele: modeleId } : serviceId ? { service: serviceId } : {};
  if (coiffeurId) requete.coiffeur = coiffeurId;

  // Pendant que le client choisit son coiffeur, les créneaux se chargent déjà (« sans préférence »
  // et chaque coiffeur s'ils sont peu nombreux) : l'étape « Date et heure » s'ouvre sans attendre.
  const prestationChoisie = modeleId ? { modele: modeleId } : serviceId ? { service: serviceId } : null;
  const clePrestation = prestationChoisie ? JSON.stringify(prestationChoisie) : null;
  const idsEligibles = eligibles.map((c) => c.id).join(",");
  useEffect(() => {
    if (etape !== 2 || !clePrestation) return;
    const base = JSON.parse(clePrestation) as Record<string, string>;
    const nbJours = nbJoursBande(salon.delai_max_reservation_j);
    const ids = idsEligibles ? idsEligibles.split(",") : [];
    for (const extra of [{}, ...(ids.length <= 4 ? ids.map((id) => ({ coiffeur: id })) : [])]) {
      prechargerCreneaux(urlOuverture(salon.slug, jourChoisi ?? aujourdhui, nbJours, { ...base, ...extra }));
    }
  }, [etape, clePrestation, idsEligibles, salon.slug, salon.delai_max_reservation_j, jourChoisi, aujourdhui]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-10">
      <div className="flex flex-col gap-3">
        <Progression etape={etape} />
        {message && etape !== 4 && <Alerte type="erreur">{message}</Alerte>}

        <Etape
          numero={1}
          titre={tp.etapePrestation}
          etat={etat(1)}
          onModifier={() => setEtape(1)}
          resume={
            nomPrestation && (
              <>
                <span className="font-medium">{nomPrestation}</span>
                <span className="text-attenue"> · {[recap.duree, recap.prix].filter(Boolean).join(" · ")}</span>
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
            <div className="flex flex-col gap-5">
              {categories.map(([categorie, liste]) => (
                <div key={categorie} className="flex flex-col gap-2">
                  {categories.length > 1 && (
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-attenue">{categorie}</h3>
                  )}
                  <ul className="flex flex-col gap-2">
                    {liste.map((s) => (
                      <li key={s.id}>
                        <button type="button" onClick={() => choisirService(s.id)} className={styleChoix}>
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="font-medium">{s.nom}</span>
                            {s.description && <span className="line-clamp-1 text-sm text-attenue">{s.description}</span>}
                            <span className="flex items-center gap-1 text-sm text-attenue">
                              <IconeHorloge width={14} height={14} />
                              {formaterDuree(s.duree_min)}
                            </span>
                          </span>
                          <span className="shrink-0 font-semibold">{formaterPrix(s.prix, salon.devise)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </Etape>

        <Etape numero={2} titre={tp.etapeCoiffeur} etat={etat(2)} onModifier={() => setEtape(2)} resume={recap.coiffeur}>
          {eligibles.length === 0 ? (
            <p className="text-sm text-attenue">{tp.aucunCoiffeur}</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {[
                { id: null, nom: tp.sansPreference, aide: tp.sansPreferenceAide, photo: null },
                ...eligibles.map((c) => ({ id: c.id, nom: c.nom, aide: c.specialites.join(" · "), photo: c.photo_url })),
              ].map((c) => (
                <li key={c.id ?? "sans"}>
                  <button type="button" onClick={() => choisirCoiffeur(c.id)} className={`${styleChoix} h-full`}>
                    <Avatar nom={c.nom} photo={c.photo} sansPreference={c.id === null} />
                    <span className="flex min-w-0 flex-col">
                      <span className="font-medium">{c.nom}</span>
                      {c.aide && <span className="line-clamp-2 text-sm text-attenue">{c.aide}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Etape>

        <Etape
          numero={3}
          titre={tp.etapeCreneau}
          etat={etat(3)}
          onModifier={() => setEtape(3)}
          resume={recap.quand && <span className="first-letter:uppercase">{recap.quand}</span>}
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
              setNonModifiable(new Date(c.debut).getTime() - Date.now() < salon.delai_annulation_h * 3600_000);
              setJourChoisi(formatInTimeZone(c.debut, salon.fuseau_horaire, "yyyy-MM-dd"));
              setMessage(null);
              setEtape(4);
            }}
            version={version}
            dateInitiale={jourChoisi}
            delaiModificationH={salon.delai_annulation_h}
          />
        </Etape>

        <Etape numero={4} titre={tp.etapeCoordonnees} etat={creneau ? etat(4) : "a-venir"}>
          {/* Sur grand écran, le récapitulatif est déjà dans la colonne de droite. */}
          <div className="flex flex-col gap-1 rounded-xl bg-sable px-4 py-3 text-sm lg:hidden">
            <span className="flex justify-between gap-3">
              <span className="font-display text-base">{nomPrestation}</span>
              <span className="shrink-0 font-semibold">{recap.prix}</span>
            </span>
            <span className="first-letter:uppercase">
              {recap.quand}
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
            {nonModifiable ? (
              <p role="note" className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
                {tp.nonModifiableAlerte(salon.delai_annulation_h)}
              </p>
            ) : (
              <p className="text-sm text-attenue">{t.rdvClient.delai(salon.delai_annulation_h)}</p>
            )}
            <Bouton type="submit" disabled={envoi} className="rounded-full">
              {envoi ? t.commun.enCours : tp.confirmer}
            </Bouton>
            <p className="text-xs text-attenue">
              {tp.donnees(salon.nom)}{" "}
              <a href="/confidentialite" target="_blank" className="underline hover:text-texte">
                {tp.lienConfidentialite}
              </a>
            </p>
          </form>
        </Etape>
      </div>

      <aside className="hidden lg:sticky lg:top-6 lg:block">
        <Recapitulatif {...recap} />
      </aside>
    </div>
  );
}
