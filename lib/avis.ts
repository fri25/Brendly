import "server-only";

/**
 * Avis clients (M8), déposés via le lien reçu par SMS : /{slug}/avis/{token}.
 * Écriture par le serveur uniquement ; la base revérifie (trigger) que le
 * rendez-vous est terminé (R6) et l'index unique impose un avis par rendez-vous (F8.2).
 */
import type { SupabaseClient } from "@supabase/supabase-js";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type EtatAvis = "possible" | "deja_donne" | "non_termine";

export type ContexteAvis = {
  rdvId: string;
  salonId: string;
  salon: string;
  slug: string;
  fuseau: string;
  couleur: string;
  logo_url: string | null;
  service: string;
  debut: string;
  etat: EtatAvis;
};

export async function contexteAvis(admin: SupabaseClient, slug: string, token: string): Promise<ContexteAvis | null> {
  if (!UUID_REGEX.test(token)) return null;
  const { data } = await admin
    .from("rendez_vous")
    .select("id, salon_id, debut, statut, services(nom), salons!inner(nom, slug, fuseau_horaire, couleur, logo_url), avis(id)")
    .eq("token_public", token)
    .eq("salons.slug", slug)
    .maybeSingle();
  if (!data) return null;

  const salon = data.salons as unknown as { nom: string; slug: string; fuseau_horaire: string; couleur: string; logo_url: string | null };
  const avis = data.avis as unknown as { id: string } | { id: string }[] | null;
  const dejaDonne = Array.isArray(avis) ? avis.length > 0 : Boolean(avis);
  return {
    rdvId: data.id,
    salonId: data.salon_id,
    salon: salon.nom,
    slug: salon.slug,
    fuseau: salon.fuseau_horaire,
    couleur: salon.couleur,
    logo_url: salon.logo_url,
    service: (data.services as unknown as { nom: string } | null)?.nom ?? "",
    debut: data.debut,
    etat: dejaDonne ? "deja_donne" : data.statut === "termine" ? "possible" : "non_termine",
  };
}

export type ResultatAvis = { ok: true; salonId: string } | { ok: false; erreur: "introuvable" | EtatAvis | "erreur" };

export async function deposerAvis(
  admin: SupabaseClient,
  slug: string,
  token: string,
  note: number,
  commentaire: string | null,
): Promise<ResultatAvis> {
  const ctx = await contexteAvis(admin, slug, token);
  if (!ctx) return { ok: false, erreur: "introuvable" };
  if (ctx.etat !== "possible") return { ok: false, erreur: ctx.etat };

  const { error } = await admin.from("avis").insert({
    salon_id: ctx.salonId,
    rendez_vous_id: ctx.rdvId,
    note,
    commentaire,
  });
  if (error) {
    if (error.code === "23505") return { ok: false, erreur: "deja_donne" };
    if (error.code === "23514") return { ok: false, erreur: "non_termine" };
    return { ok: false, erreur: "erreur" };
  }
  return { ok: true, salonId: ctx.salonId };
}
