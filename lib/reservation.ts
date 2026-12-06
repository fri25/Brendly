import "server-only";

/**
 * Réservation publique (IMPLEMENTATION.md §6, règles de sécurité 1 à 5).
 *
 * Toutes ces fonctions reçoivent le client « admin » (service_role) : le
 * visiteur anonyme n'écrit JAMAIS directement dans rendez_vous ni clients.
 * D'où des vérifications explicites, et un filtre salon_id sur chaque requête :
 *   - salon actif et abonnement non suspendu (R4)
 *   - service actif, coiffeur actif et rattaché au service
 *   - créneau réellement libre (recalculé ici, jamais fourni par le client)
 *   - limites anti-spam (par IP et par numéro)
 * La contrainte d'exclusion en base reste le dernier garde-fou (« créneau pris »).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, format, parseISO } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { calculerCreneaux, choisirSansPreference, type Creneau } from "@/lib/creneaux";
import { normaliserHeure, type Plage } from "@/lib/horaires";

export const LIMITE_TENTATIVES_PAR_IP_HEURE = 10;
export const LIMITE_RDV_A_VENIR_PAR_NUMERO = 3;
const STATUTS_ACTIFS = ["en_attente", "confirme"] as const;

export type CodeErreur =
  | "salon_indisponible"
  | "prestation_inconnue"
  | "coiffeur_inconnu"
  | "date_invalide"
  | "creneau_indisponible"
  | "creneau_pris"
  | "trop_de_tentatives"
  | "trop_de_rendez_vous"
  | "rdv_introuvable"
  | "modification_impossible"
  | "erreur";

export type Resultat<T> = { ok: true; valeur: T } | { ok: false; erreur: CodeErreur };

const echec = (erreur: CodeErreur): { ok: false; erreur: CodeErreur } => ({ ok: false, erreur });

// =============================================================================
// Chargement
// =============================================================================

export type SalonReservable = {
  id: string;
  nom: string;
  slug: string;
  fuseau_horaire: string;
  devise: string;
  confirmation_auto: boolean;
  delai_annulation_h: number;
  delai_min_reservation_h: number;
  delai_max_reservation_j: number;
};

const COLONNES_SALON =
  "id, nom, slug, fuseau_horaire, devise, confirmation_auto, delai_annulation_h, delai_min_reservation_h, delai_max_reservation_j";

/** Salon actif dont l'abonnement n'est pas suspendu, sinon null. */
export async function salonReservable(admin: SupabaseClient, slug: string): Promise<SalonReservable | null> {
  const { data } = await admin
    .from("salons")
    .select(`${COLONNES_SALON}, actif, abonnements(statut)`)
    .eq("slug", slug)
    .maybeSingle();
  if (!data || !data.actif) return null;
  const abonnement = data.abonnements as unknown as { statut: string } | null;
  if (abonnement?.statut === "suspendu") return null;
  // Champs de contrôle retirés : seules les colonnes de SalonReservable sont renvoyées.
  const salon: Record<string, unknown> = { ...data };
  delete salon.actif;
  delete salon.abonnements;
  return salon as SalonReservable;
}

type Prestation = {
  serviceId: string;
  modeleId: string | null;
  dureeMin: number;
  coiffeursEligibles: string[];
};

/** Service (ou modèle) actif du salon et coiffeurs actifs qui le réalisent. */
async function resoudrePrestation(
  admin: SupabaseClient,
  salonId: string,
  serviceId: string | null,
  modeleId: string | null,
): Promise<Prestation | null> {
  let dureeModele: number | null = null;
  let idService = serviceId;

  if (modeleId) {
    const { data: modele } = await admin
      .from("modeles")
      .select("service_id, duree_min")
      .eq("id", modeleId)
      .eq("salon_id", salonId)
      .eq("actif", true)
      .maybeSingle();
    if (!modele?.service_id) return null;
    if (idService && idService !== modele.service_id) return null;
    idService = modele.service_id as string;
    dureeModele = modele.duree_min as number | null;
  }
  if (!idService) return null;

  const { data: service } = await admin
    .from("services")
    .select("id, duree_min")
    .eq("id", idService)
    .eq("salon_id", salonId)
    .eq("actif", true)
    .maybeSingle();
  if (!service) return null;

  const { data: liens } = await admin
    .from("coiffeurs_services")
    .select("coiffeur_id, coiffeurs!inner(actif)")
    .eq("salon_id", salonId)
    .eq("service_id", idService)
    .eq("coiffeurs.actif", true);

  return {
    serviceId: idService,
    modeleId,
    dureeMin: dureeModele ?? (service.duree_min as number),
    coiffeursEligibles: (liens ?? []).map((l) => l.coiffeur_id as string).sort(),
  };
}

/** Bornes UTC d'une journée locale du salon. */
export function bornesJour(date: string, fuseau: string): { debut: Date; fin: Date } {
  const lendemain = format(addDays(parseISO(date), 1), "yyyy-MM-dd");
  return {
    debut: fromZonedTime(`${date}T00:00:00`, fuseau),
    fin: fromZonedTime(`${lendemain}T00:00:00`, fuseau),
  };
}

type OptionsCreneaux = {
  date: string;
  dureeMin: number;
  coiffeurIds: string[];
  maintenant: Date;
  /** Rendez-vous à ignorer (déplacement d'un rendez-vous existant). */
  exclureRdvId?: string;
};

type ResultatJour = { creneaux: Creneau[]; charge: Map<string, number> };

/** Charge horaires, fermetures et occupations, puis calcule les créneaux publics. */
async function creneauxDuJour(admin: SupabaseClient, salon: SalonReservable, o: OptionsCreneaux): Promise<ResultatJour> {
  const parJour = await creneauxDesJours(admin, salon, [o.date], o);
  return parJour.get(o.date)!;
}

/**
 * Même calcul sur plusieurs jours consécutifs, avec une seule série de requêtes
 * (la bande des jours du parcours grise ceux qui n'ont aucun créneau).
 */
async function creneauxDesJours(
  admin: SupabaseClient,
  salon: SalonReservable,
  dates: string[],
  o: Omit<OptionsCreneaux, "date">,
): Promise<Map<string, ResultatJour>> {
  const resultat = new Map<string, ResultatJour>();
  if (o.coiffeurIds.length === 0 || dates.length === 0) {
    for (const date of dates) resultat.set(date, { creneaux: [], charge: new Map() });
    return resultat;
  }
  const premier = dates[0];
  const dernier = dates.at(-1)!;
  const debut = bornesJour(premier, salon.fuseau_horaire).debut;
  const fin = bornesJour(dernier, salon.fuseau_horaire).fin;

  let requeteRdv = admin
    .from("rendez_vous")
    .select("id, coiffeur_id, debut, fin")
    .eq("salon_id", salon.id)
    .in("coiffeur_id", o.coiffeurIds)
    .in("statut", STATUTS_ACTIFS)
    .lt("debut", fin.toISOString())
    .gt("fin", debut.toISOString());
  if (o.exclureRdvId) requeteRdv = requeteRdv.neq("id", o.exclureRdvId);

  const [horaires, indispos, rdvs, horairesSalon, fermetures] = await Promise.all([
    admin.from("horaires_coiffeurs").select("coiffeur_id, jour_semaine, heure_debut, heure_fin").in("coiffeur_id", o.coiffeurIds),
    admin
      .from("indisponibilites")
      .select("coiffeur_id, debut, fin")
      .in("coiffeur_id", o.coiffeurIds)
      .lt("debut", fin.toISOString())
      .gt("fin", debut.toISOString()),
    requeteRdv,
    admin.from("horaires_salon").select("jour_semaine, heure_debut, heure_fin").eq("salon_id", salon.id),
    admin
      .from("fermetures_salon")
      .select("date_debut, date_fin")
      .eq("salon_id", salon.id)
      .lte("date_debut", dernier)
      .gte("date_fin", premier),
  ]);

  const versPlage = (h: { jour_semaine: number; heure_debut: string; heure_fin: string }): Plage => ({
    jour: h.jour_semaine,
    debut: normaliserHeure(h.heure_debut),
    fin: normaliserHeure(h.heure_fin),
  });
  const plagesSalon = (horairesSalon.data ?? []).map(versPlage);
  const coiffeurs = o.coiffeurIds.map((id) => ({
    id,
    horaires: (horaires.data ?? []).filter((h) => h.coiffeur_id === id).map(versPlage),
    occupations: [
      ...(indispos.data ?? []).filter((i) => i.coiffeur_id === id),
      ...(rdvs.data ?? []).filter((r) => r.coiffeur_id === id),
    ],
  }));

  for (const date of dates) {
    const bornes = bornesJour(date, salon.fuseau_horaire);
    // Charge du jour : nombre de rendez-vous de chaque coiffeur ce jour-là (choix « sans préférence »).
    const charge = new Map<string, number>();
    for (const r of rdvs.data ?? []) {
      if (new Date(r.debut) < bornes.fin && new Date(r.fin) > bornes.debut) {
        charge.set(r.coiffeur_id, (charge.get(r.coiffeur_id) ?? 0) + 1);
      }
    }
    const creneaux = calculerCreneaux({
      date,
      fuseau: salon.fuseau_horaire,
      dureeMin: o.dureeMin,
      maintenant: o.maintenant,
      delaiMinH: salon.delai_min_reservation_h,
      delaiMaxJ: salon.delai_max_reservation_j,
      horairesSalon: plagesSalon,
      fermetures: (fermetures.data ?? []).filter((f) => f.date_debut <= date && f.date_fin >= date),
      coiffeurs,
    });
    resultat.set(date, { creneaux, charge });
  }
  return resultat;
}

/** La date demandée doit être entre aujourd'hui et aujourd'hui + délai max (dates locales). */
function dateDansLaFenetre(date: string, salon: SalonReservable, maintenant: Date): boolean {
  const aujourdhui = formatInTimeZone(maintenant, salon.fuseau_horaire, "yyyy-MM-dd");
  const limite = format(addDays(parseISO(aujourdhui), salon.delai_max_reservation_j), "yyyy-MM-dd");
  return date >= aujourdhui && date <= limite;
}

// =============================================================================
// Recherche de créneaux (GET /api/creneaux)
// =============================================================================

export type DemandeCreneaux = {
  slug: string;
  serviceId: string | null;
  modeleId: string | null;
  coiffeurId: string | null;
  date: string;
  /** Lien client : déplacement du rendez-vous (même service, même coiffeur). */
  token?: string | null;
};

export async function rechercherCreneaux(
  admin: SupabaseClient,
  d: DemandeCreneaux,
  maintenant = new Date(),
): Promise<Resultat<Creneau[]>> {
  const salon = await salonReservable(admin, d.slug);
  if (!salon) return echec("salon_indisponible");
  if (!dateDansLaFenetre(d.date, salon, maintenant)) return { ok: true, valeur: [] };

  if (d.token) {
    const rdv = await rdvActifParToken(admin, salon.id, d.token);
    if (!rdv) return echec("rdv_introuvable");
    const { creneaux } = await creneauxDuJour(admin, salon, {
      date: d.date,
      dureeMin: dureeEnMinutes(rdv),
      coiffeurIds: [rdv.coiffeur_id],
      maintenant,
      exclureRdvId: rdv.id,
    });
    return { ok: true, valeur: creneaux };
  }

  const prestation = await resoudrePrestation(admin, salon.id, d.serviceId, d.modeleId);
  if (!prestation) return echec("prestation_inconnue");
  if (d.coiffeurId && !prestation.coiffeursEligibles.includes(d.coiffeurId)) return echec("coiffeur_inconnu");

  const { creneaux, charge } = await creneauxDuJour(admin, salon, {
    date: d.date,
    dureeMin: prestation.dureeMin,
    coiffeurIds: d.coiffeurId ? [d.coiffeurId] : prestation.coiffeursEligibles,
    maintenant,
  });
  return { ok: true, valeur: d.coiffeurId ? creneaux : choisirSansPreference(creneaux, charge) };
}

/** Nombre maximal de jours examinés en une demande de disponibilités. */
export const JOURS_DISPONIBILITES_MAX = 31;

/**
 * Jours (dates locales) qui ont au moins un créneau libre, à partir de d.date et sur `nbJours` jours.
 * Sert à griser les jours fermés ou complets dans la bande des jours.
 */
export async function rechercherJoursDisponibles(
  admin: SupabaseClient,
  d: DemandeCreneaux,
  nbJours: number,
  maintenant = new Date(),
): Promise<Resultat<string[]>> {
  const salon = await salonReservable(admin, d.slug);
  if (!salon) return echec("salon_indisponible");
  const dates = Array.from({ length: Math.min(Math.max(nbJours, 1), JOURS_DISPONIBILITES_MAX) }, (_, i) =>
    format(addDays(parseISO(d.date), i), "yyyy-MM-dd"),
  ).filter((date) => dateDansLaFenetre(date, salon, maintenant));

  let options: Omit<OptionsCreneaux, "date">;
  if (d.token) {
    const rdv = await rdvActifParToken(admin, salon.id, d.token);
    if (!rdv) return echec("rdv_introuvable");
    options = { dureeMin: dureeEnMinutes(rdv), coiffeurIds: [rdv.coiffeur_id], maintenant, exclureRdvId: rdv.id };
  } else {
    const prestation = await resoudrePrestation(admin, salon.id, d.serviceId, d.modeleId);
    if (!prestation) return echec("prestation_inconnue");
    if (d.coiffeurId && !prestation.coiffeursEligibles.includes(d.coiffeurId)) return echec("coiffeur_inconnu");
    options = { dureeMin: prestation.dureeMin, coiffeurIds: d.coiffeurId ? [d.coiffeurId] : prestation.coiffeursEligibles, maintenant };
  }

  const parJour = await creneauxDesJours(admin, salon, dates, options);
  return { ok: true, valeur: dates.filter((date) => (parJour.get(date)?.creneaux.length ?? 0) > 0) };
}

// =============================================================================
// Création (POST /api/reservations)
// =============================================================================

export type DemandeReservation = {
  slug: string;
  serviceId: string | null;
  modeleId: string | null;
  coiffeurId: string | null;
  debut: string; // ISO
  nom: string;
  telephone: string; // déjà normalisé (E.164)
  email: string | null;
  consentementSms: boolean;
};

export type ReservationCreee = {
  /** Interne (notifications) : jamais renvoyé au navigateur. */
  id: string;
  token: string;
  statut: "confirme" | "en_attente";
  debut: string;
  fin: string;
};

export async function creerReservation(
  admin: SupabaseClient,
  d: DemandeReservation,
  ipHash: string,
  maintenant = new Date(),
): Promise<Resultat<ReservationCreee>> {
  const salon = await salonReservable(admin, d.slug);
  if (!salon) return echec("salon_indisponible");

  // Anti-spam par IP (chaque tentative est journalisée, réussie ou non).
  const ilYaUneHeure = new Date(maintenant.getTime() - 3600_000).toISOString();
  const { count: tentatives } = await admin
    .from("tentatives_reservation")
    .select("id", { count: "exact", head: true })
    .eq("ip_hash", ipHash)
    .gte("created_at", ilYaUneHeure);
  if ((tentatives ?? 0) >= LIMITE_TENTATIVES_PAR_IP_HEURE) return echec("trop_de_tentatives");
  await admin.from("tentatives_reservation").insert({ salon_id: salon.id, ip_hash: ipHash, telephone: d.telephone });

  const prestation = await resoudrePrestation(admin, salon.id, d.serviceId, d.modeleId);
  if (!prestation) return echec("prestation_inconnue");
  if (d.coiffeurId && !prestation.coiffeursEligibles.includes(d.coiffeurId)) return echec("coiffeur_inconnu");

  const debutDemande = new Date(d.debut);
  if (Number.isNaN(debutDemande.getTime())) return echec("date_invalide");
  const date = formatInTimeZone(debutDemande, salon.fuseau_horaire, "yyyy-MM-dd");
  if (!dateDansLaFenetre(date, salon, maintenant)) return echec("creneau_indisponible");

  // Le créneau est recalculé côté serveur : jamais de confiance dans le navigateur.
  const { creneaux, charge } = await creneauxDuJour(admin, salon, {
    date,
    dureeMin: prestation.dureeMin,
    coiffeurIds: d.coiffeurId ? [d.coiffeurId] : prestation.coiffeursEligibles,
    maintenant,
  });
  const candidats = creneaux.filter((c) => c.debut.getTime() === debutDemande.getTime());
  const creneau = d.coiffeurId ? candidats[0] : choisirSansPreference(candidats, charge)[0];
  if (!creneau) return echec("creneau_indisponible");

  // Fiche client (propre au salon), identifiée par le numéro.
  const client = await trouverOuCreerClient(admin, salon.id, d, maintenant);
  if (!client) return echec("erreur");
  // Numéro non vérifié (pas encore de code SMS) : seul un client déjà venu est confirmé d'office.
  const connu = await clientConnu(admin, salon.id, client);

  const { count: aVenir } = await admin
    .from("rendez_vous")
    .select("id", { count: "exact", head: true })
    .eq("salon_id", salon.id)
    .eq("client_id", client)
    .in("statut", STATUTS_ACTIFS)
    .gt("debut", maintenant.toISOString());
  if ((aVenir ?? 0) >= LIMITE_RDV_A_VENIR_PAR_NUMERO) return echec("trop_de_rendez_vous");

  const statut = salon.confirmation_auto && connu ? "confirme" : "en_attente";
  const { data: rdv, error } = await admin
    .from("rendez_vous")
    .insert({
      salon_id: salon.id,
      client_id: client,
      coiffeur_id: creneau.coiffeurId,
      service_id: prestation.serviceId,
      modele_id: prestation.modeleId,
      debut: creneau.debut.toISOString(),
      fin: creneau.fin.toISOString(),
      statut,
      origine: "en_ligne",
    })
    .select("id, token_public, statut, debut, fin")
    .single();

  if (error) return echec(error.code === "23P01" ? "creneau_pris" : "erreur");
  return {
    ok: true,
    valeur: { id: rdv.id, token: rdv.token_public, statut: rdv.statut, debut: rdv.debut, fin: rdv.fin },
  };
}

/**
 * Client « connu » du salon : il est déjà venu (rendez-vous terminé) ou le salon
 * lui a lui-même pris un rendez-vous. Un numéro inconnu peut être faux : ses
 * réservations restent en attente jusqu'à la confirmation du salon.
 */
async function clientConnu(admin: SupabaseClient, salonId: string, clientId: string): Promise<boolean> {
  const { count } = await admin
    .from("rendez_vous")
    .select("id", { count: "exact", head: true })
    .eq("salon_id", salonId)
    .eq("client_id", clientId)
    .or("statut.eq.termine,origine.eq.salon");
  return (count ?? 0) > 0;
}

/**
 * Retrouve le client par son numéro ou le crée. Un client existant garde le nom
 * saisi par le salon (le formulaire public ne l'écrase pas) ; le consentement SMS
 * et l'email ne sont ajoutés que s'ils manquaient.
 */
async function trouverOuCreerClient(
  admin: SupabaseClient,
  salonId: string,
  d: DemandeReservation,
  maintenant: Date,
): Promise<string | null> {
  const lire = () =>
    admin
      .from("clients")
      .select("id, email, consentement_sms")
      .eq("salon_id", salonId)
      .eq("telephone", d.telephone)
      .maybeSingle();

  const { data: existant } = await lire();
  if (existant) {
    const maj: Record<string, unknown> = {};
    if (d.consentementSms && !existant.consentement_sms) {
      maj.consentement_sms = true;
      maj.consentement_sms_le = maintenant.toISOString();
    }
    if (d.email && !existant.email) maj.email = d.email;
    if (Object.keys(maj).length) await admin.from("clients").update(maj).eq("id", existant.id).eq("salon_id", salonId);
    return existant.id as string;
  }

  const { data, error } = await admin
    .from("clients")
    .insert({
      salon_id: salonId,
      nom: d.nom,
      telephone: d.telephone,
      email: d.email,
      consentement_sms: d.consentementSms,
      consentement_sms_le: d.consentementSms ? maintenant.toISOString() : null,
    })
    .select("id")
    .single();
  if (!error) return data.id as string;
  // Deux réservations simultanées du même numéro : la fiche vient d'être créée.
  if (error.code === "23505") return ((await lire()).data?.id as string | undefined) ?? null;
  return null;
}

// =============================================================================
// Lien client /{slug}/rdv/{token} : consultation, annulation, déplacement
// =============================================================================

type RdvToken = { id: string; coiffeur_id: string; debut: string; fin: string; statut: string };

function dureeEnMinutes(rdv: { debut: string; fin: string }): number {
  return Math.round((new Date(rdv.fin).getTime() - new Date(rdv.debut).getTime()) / 60_000);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function rdvActifParToken(admin: SupabaseClient, salonId: string, token: string): Promise<RdvToken | null> {
  if (!UUID_REGEX.test(token)) return null;
  const { data } = await admin
    .from("rendez_vous")
    .select("id, coiffeur_id, debut, fin, statut")
    .eq("salon_id", salonId)
    .eq("token_public", token)
    .in("statut", STATUTS_ACTIFS)
    .maybeSingle();
  return (data as RdvToken | null) ?? null;
}

export type RdvClient = {
  debut: string;
  fin: string;
  statut: "en_attente" | "confirme" | "annule" | "termine" | "absent";
  service: string;
  coiffeur: string;
  client: string;
  salon: {
    nom: string;
    slug: string;
    fuseau_horaire: string;
    telephone: string | null;
    whatsapp: string | null;
    adresse: string | null;
    ville: string | null;
    couleur: string;
    logo_url: string | null;
  };
  modifiable: boolean;
  delaiAnnulationH: number;
  delaiMaxJ: number;
  reservable: boolean;
};

/** Le client peut annuler/déplacer jusqu'à X heures avant le rendez-vous (R2). */
export function estModifiable(rdv: { debut: string; statut: string }, delaiH: number, maintenant: Date): boolean {
  return (
    (STATUTS_ACTIFS as readonly string[]).includes(rdv.statut) &&
    new Date(rdv.debut).getTime() - maintenant.getTime() >= delaiH * 3600_000
  );
}

/** Le lien n'est valable que pour le salon de son adresse (slug + token). */
export async function rdvParToken(
  admin: SupabaseClient,
  slug: string,
  token: string,
  maintenant = new Date(),
): Promise<RdvClient | null> {
  if (!UUID_REGEX.test(token)) return null;
  const { data } = await admin
    .from("rendez_vous")
    .select(
      "debut, fin, statut, services(nom), coiffeurs(nom), clients(nom), salons!inner(nom, slug, fuseau_horaire, telephone, whatsapp, adresse, ville, couleur, logo_url, delai_annulation_h, delai_max_reservation_j)",
    )
    .eq("token_public", token)
    .eq("salons.slug", slug)
    .maybeSingle();
  if (!data) return null;

  const un = <T,>(v: unknown) => v as T;
  const salon = un<RdvClient["salon"] & { delai_annulation_h: number; delai_max_reservation_j: number }>(data.salons);
  const { delai_annulation_h, delai_max_reservation_j, ...infosSalon } = salon;
  return {
    debut: data.debut,
    fin: data.fin,
    statut: data.statut,
    service: un<{ nom: string } | null>(data.services)?.nom ?? "",
    coiffeur: un<{ nom: string } | null>(data.coiffeurs)?.nom ?? "",
    client: un<{ nom: string } | null>(data.clients)?.nom ?? "",
    salon: infosSalon,
    modifiable: estModifiable(data, delai_annulation_h, maintenant),
    delaiAnnulationH: delai_annulation_h,
    delaiMaxJ: delai_max_reservation_j,
    reservable: (await salonReservable(admin, slug)) !== null,
  };
}

/** Contexte commun : salon (même suspendu, pour pouvoir annuler) + rdv actif modifiable. */
async function rdvModifiable(admin: SupabaseClient, slug: string, token: string, maintenant: Date) {
  const { data: salon } = await admin.from("salons").select(COLONNES_SALON).eq("slug", slug).maybeSingle();
  if (!salon) return null;
  const rdv = await rdvActifParToken(admin, salon.id, token);
  if (!rdv) return null;
  return { salon: salon as SalonReservable, rdv, modifiable: estModifiable(rdv, salon.delai_annulation_h, maintenant) };
}

export async function annulerParToken(
  admin: SupabaseClient,
  slug: string,
  token: string,
  maintenant = new Date(),
): Promise<Resultat<{ rdvId: string }>> {
  const ctx = await rdvModifiable(admin, slug, token, maintenant);
  if (!ctx) return echec("rdv_introuvable");
  if (!ctx.modifiable) return echec("modification_impossible");

  const { error } = await admin
    .from("rendez_vous")
    .update({ statut: "annule" })
    .eq("id", ctx.rdv.id)
    .eq("salon_id", ctx.salon.id)
    .in("statut", STATUTS_ACTIFS);
  return error ? echec("erreur") : { ok: true, valeur: { rdvId: ctx.rdv.id } };
}

export async function deplacerParToken(
  admin: SupabaseClient,
  slug: string,
  token: string,
  nouveauDebut: string,
  maintenant = new Date(),
): Promise<Resultat<{ rdvId: string; debut: string; fin: string }>> {
  const ctx = await rdvModifiable(admin, slug, token, maintenant);
  if (!ctx) return echec("rdv_introuvable");
  if (!ctx.modifiable) return echec("modification_impossible");
  // Déplacer = reprendre un créneau : interdit si le salon ne prend plus de réservations.
  const salon = await salonReservable(admin, slug);
  if (!salon) return echec("salon_indisponible");

  const debut = new Date(nouveauDebut);
  if (Number.isNaN(debut.getTime())) return echec("date_invalide");
  const date = formatInTimeZone(debut, salon.fuseau_horaire, "yyyy-MM-dd");
  if (!dateDansLaFenetre(date, salon, maintenant)) return echec("creneau_indisponible");

  const { creneaux } = await creneauxDuJour(admin, salon, {
    date,
    dureeMin: dureeEnMinutes(ctx.rdv),
    coiffeurIds: [ctx.rdv.coiffeur_id],
    maintenant,
    exclureRdvId: ctx.rdv.id,
  });
  const creneau = creneaux.find((c) => c.debut.getTime() === debut.getTime());
  if (!creneau) return echec("creneau_indisponible");

  const { data, error } = await admin
    .from("rendez_vous")
    .update({ debut: creneau.debut.toISOString(), fin: creneau.fin.toISOString() })
    .eq("id", ctx.rdv.id)
    .eq("salon_id", salon.id)
    .in("statut", STATUTS_ACTIFS)
    .select("debut, fin")
    .single();
  if (error) return echec(error.code === "23P01" ? "creneau_pris" : "erreur");
  return { ok: true, valeur: { rdvId: ctx.rdv.id, ...data } };
}
