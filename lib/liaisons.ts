import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Synchronise la table coiffeurs_services depuis un côté de la relation.
 *   cote = "service"  : `id` est un service, `autres` = coiffeurs choisis
 *   cote = "coiffeur" : `id` est un coiffeur, `autres` = services choisis
 * Les `autres` doivent déjà être filtrés sur le salon (la clé composée
 * (x_id, salon_id) refuse de toute façon un mélange entre salons).
 */
export async function synchroniserCoiffeursServices(
  supabase: SupabaseClient,
  salonId: string,
  cote: "service" | "coiffeur",
  id: string,
  autres: string[],
): Promise<{ error: unknown }> {
  const colonneId = cote === "service" ? "service_id" : "coiffeur_id";
  const colonneAutre = cote === "service" ? "coiffeur_id" : "service_id";

  let suppression = supabase
    .from("coiffeurs_services")
    .delete()
    .eq("salon_id", salonId)
    .eq(colonneId, id);
  if (autres.length > 0) suppression = suppression.not(colonneAutre, "in", `(${autres.join(",")})`);
  const { error: eSuppr } = await suppression;
  if (eSuppr) return { error: eSuppr };

  if (autres.length === 0) return { error: null };

  const lignes = autres.map((autre) => ({
    salon_id: salonId,
    [colonneId]: id,
    [colonneAutre]: autre,
  }));
  const { error } = await supabase
    .from("coiffeurs_services")
    .upsert(lignes, { onConflict: "coiffeur_id,service_id", ignoreDuplicates: true });
  return { error };
}
