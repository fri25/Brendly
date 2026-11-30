"use server";

import { refresh } from "next/cache";
import { deposerAvis } from "@/lib/avis";
import { reussite, type EtatAction } from "@/lib/etat-action";
import { invaliderVitrine } from "@/lib/invalidation";
import { creerClientAdmin } from "@/lib/supabase/admin";
import { t } from "@/lib/textes";
import { erreursParChamp, schemaAvis, texte } from "@/lib/validation";

const MESSAGES = {
  introuvable: t.erreursReservation.rdv_introuvable,
  deja_donne: t.avis.dejaDonne,
  non_termine: t.avis.nonTermine,
  possible: t.commun.erreur,
  erreur: t.commun.erreur,
} as const;

export async function envoyerAvis(slug: string, token: string, _: EtatAction, formData: FormData): Promise<EtatAction> {
  const res = schemaAvis.safeParse({ note: texte(formData, "note"), commentaire: texte(formData, "commentaire") });
  if (!res.success) return { erreurs: erreursParChamp(res.error) };

  const r = await deposerAvis(creerClientAdmin(), slug, token, res.data.note, res.data.commentaire);
  if (!r.ok) return { message: MESSAGES[r.erreur] };

  // La note moyenne de la page publique doit refléter ce nouvel avis.
  invaliderVitrine(r.salonId);
  refresh();
  return reussite(t.avis.merci);
}
