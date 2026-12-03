import "server-only";

import { creerClientAdmin } from "@/lib/supabase/admin";

const CODE_REGEX = /^[a-z2-9]{12}$/;

/** Adresse sans salon (slug réservé) : affiche la page « introuvable ». */
const INVALIDE = "/lien-invalide";

/**
 * Suit un lien court reçu par SMS : /r/{code} ou /a/{code} → page complète.
 * La page d'arrivée refait toutes les vérifications (salon, statut, délais).
 */
export async function suivreLienCourt(code: string, page: "rdv" | "avis"): Promise<Response> {
  let chemin = INVALIDE;
  // Majuscule ajoutée par certains claviers quand le lien est recopié à la main.
  const normalise = code.toLowerCase();
  if (CODE_REGEX.test(normalise)) {
    const { data, error } = await creerClientAdmin()
      .from("rendez_vous")
      .select("token_public, salons(slug)")
      .eq("code_court", normalise)
      .maybeSingle<{ token_public: string; salons: { slug: string } | null }>();
    if (error) return new Response(null, { status: 503 });
    if (data?.salons) chemin = `/${data.salons.slug}/${page}/${data.token_public}`;
  }
  return new Response(null, {
    status: 307,
    headers: { Location: chemin, "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}
