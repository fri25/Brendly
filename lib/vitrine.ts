import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { normaliserHeure, type Plage } from "@/lib/horaires";
import { creerClientAdmin } from "@/lib/supabase/admin";

/**
 * Données publiques d'un salon (page /{slug} et parcours de réservation).
 *
 * Mises en cache : la page reste légère et rapide sur mobile. Le cache est
 * invalidé par les actions du dashboard (tag « salon:{id} », voir
 * lib/invalidation.ts) et expire de toute façon au bout de quelques minutes,
 * ce qui borne le délai de prise en compte d'une suspension d'abonnement.
 *
 * Lecture avec la clé service_role pour connaître le statut d'abonnement et les
 * liens coiffeur ↔ service : seules des colonnes publiques sont renvoyées, et
 * toutes les requêtes filtrent sur le salon.
 */

export type VitrineSalon = {
  id: string;
  nom: string;
  slug: string;
  description: string | null;
  adresse: string | null;
  ville: string | null;
  telephone: string | null;
  fuseau_horaire: string;
  devise: string;
  delai_max_reservation_j: number;
  confirmation_auto: boolean;
  delai_annulation_h: number;
  logo_url: string | null;
  couverture_url: string | null;
  couleur: string;
  whatsapp: string | null;
  ordre_categories: string[];
};

export type VitrineService = {
  id: string;
  nom: string;
  categorie: string | null;
  description: string | null;
  duree_min: number;
  prix: number;
};

export type VitrineCoiffeur = { id: string; nom: string; photo_url: string | null; specialites: string[] };

export type VitrineModele = {
  id: string;
  titre: string;
  description: string | null;
  photos: string[];
  prix: number | null;
  duree_min: number | null;
  service_id: string | null;
};

export type VitrineAvis = {
  /** Moyenne des avis non masqués (null : aucun avis). */
  moyenne: number | null;
  nombre: number;
  /** Derniers avis avec commentaire (anonymes : aucun nom affiché). */
  derniers: { note: number; commentaire: string; created_at: string }[];
};

export type Vitrine = {
  salon: VitrineSalon;
  services: VitrineService[];
  coiffeurs: VitrineCoiffeur[];
  /** Pour chaque service : identifiants des coiffeurs actifs qui le réalisent. */
  coiffeursParService: Record<string, string[]>;
  modeles: VitrineModele[];
  horaires: Plage[];
  /** Fermetures exceptionnelles (dates seulement, sans motif) pour « ouvert maintenant ». */
  fermetures: { date_debut: string; date_fin: string }[];
  avis: VitrineAvis;
};

export async function chargerVitrine(slug: string): Promise<Vitrine | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(`vitrine:${slug}`);

  const admin = creerClientAdmin();
  const { data: brut } = await admin
    .from("salons")
    .select(
      "id, nom, slug, description, adresse, ville, telephone, fuseau_horaire, devise, delai_max_reservation_j, confirmation_auto, delai_annulation_h, logo_url, couverture_url, couleur, whatsapp, ordre_categories, actif, abonnements(statut)",
    )
    .eq("slug", slug)
    .maybeSingle();
  const abonnement = brut?.abonnements as unknown as { statut: string } | null;
  if (!brut || !brut.actif || abonnement?.statut === "suspendu") return null;

  // Champs de contrôle retirés : seules des colonnes publiques sont renvoyées.
  const salon = { ...brut } as Record<string, unknown> & { id: string };
  delete salon.actif;
  delete salon.abonnements;
  cacheTag(`salon:${salon.id}`);

  const [services, coiffeurs, liens, modeles, horaires, avis, fermetures] = await Promise.all([
    admin
      .from("services")
      .select("id, nom, categorie, description, duree_min, prix")
      .eq("salon_id", salon.id)
      .eq("actif", true)
      .order("categorie", { nullsFirst: false })
      .order("nom"),
    admin
      .from("coiffeurs")
      .select("id, nom, photo_url, specialites")
      .eq("salon_id", salon.id)
      .eq("actif", true)
      .order("nom"),
    admin.from("coiffeurs_services").select("coiffeur_id, service_id").eq("salon_id", salon.id),
    admin
      .from("modeles")
      .select("id, titre, description, photos, prix, duree_min, service_id")
      .eq("salon_id", salon.id)
      .eq("actif", true)
      .order("created_at", { ascending: false }),
    admin.from("horaires_salon").select("jour_semaine, heure_debut, heure_fin").eq("salon_id", salon.id),
    admin
      .from("avis")
      .select("note, commentaire, created_at")
      .eq("salon_id", salon.id)
      .eq("masque", false)
      .order("created_at", { ascending: false })
      .limit(1000),
    admin
      .from("fermetures_salon")
      .select("date_debut, date_fin")
      .eq("salon_id", salon.id)
      .order("date_fin", { ascending: false })
      .limit(50),
  ]);

  const notes = (avis.data ?? []).map((a) => a.note as number);

  const idsServices = new Set((services.data ?? []).map((s) => s.id));
  const idsCoiffeurs = new Set((coiffeurs.data ?? []).map((c) => c.id));
  const coiffeursParService: Record<string, string[]> = {};
  for (const l of liens.data ?? []) {
    if (!idsServices.has(l.service_id) || !idsCoiffeurs.has(l.coiffeur_id)) continue;
    (coiffeursParService[l.service_id] ??= []).push(l.coiffeur_id);
  }

  return {
    salon: salon as VitrineSalon,
    services: (services.data ?? []) as VitrineService[],
    coiffeurs: (coiffeurs.data ?? []) as VitrineCoiffeur[],
    coiffeursParService,
    // Un modèle n'est réservable que si son service est actif et réalisé par quelqu'un.
    modeles: ((modeles.data ?? []) as VitrineModele[]).map((m) => ({
      ...m,
      service_id: m.service_id && coiffeursParService[m.service_id]?.length ? m.service_id : null,
    })),
    horaires: (horaires.data ?? []).map((h) => ({
      jour: h.jour_semaine,
      debut: normaliserHeure(h.heure_debut),
      fin: normaliserHeure(h.heure_fin),
    })),
    fermetures: (fermetures.data ?? []) as { date_debut: string; date_fin: string }[],
    avis: {
      moyenne: notes.length ? notes.reduce((a, b) => a + b, 0) / notes.length : null,
      nombre: notes.length,
      derniers: (avis.data ?? [])
        .filter((a) => a.commentaire)
        .slice(0, 5)
        .map((a) => ({ note: a.note as number, commentaire: a.commentaire as string, created_at: a.created_at as string })),
    },
  };
}

/**
 * Regroupe des prestations par catégorie, dans l'ordre choisi par le salon ;
 * les catégories non classées suivent par ordre alphabétique, « Autres » en dernier.
 */
export function grouperParCategorie<T extends { categorie: string | null }>(
  services: T[],
  ordre: string[],
  sansCategorie: string,
): [string, T[]][] {
  const groupes = new Map<string, T[]>();
  for (const s of services) {
    const cat = s.categorie ?? sansCategorie;
    groupes.set(cat, [...(groupes.get(cat) ?? []), s]);
  }
  const rang = (cat: string) => {
    if (cat === sansCategorie) return Number.MAX_SAFE_INTEGER;
    const i = ordre.indexOf(cat);
    return i === -1 ? ordre.length : i;
  };
  return [...groupes].sort(([a], [b]) => rang(a) - rang(b) || a.localeCompare(b, "fr"));
}
