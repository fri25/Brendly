import "server-only";

/**
 * Inscription avec confirmation d'email envoyée par NOTRE fournisseur (Gmail), comme
 * le mot de passe oublié (lib/mot-de-passe.ts). Supabase crée le compte sans écrire :
 * son propre envoi (SMTP du projet) faisait échouer toute l'inscription en production
 * (« Error sending confirmation email », HTTP 500).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { FournisseurEmail } from "@/lib/email";
import { urlSite } from "@/lib/site";
import { t } from "@/lib/textes";

export type DonneesInscription = { nom: string; email: string; motDePasse: string; suite: string };

/** `code` : code d'erreur Supabase Auth (email déjà pris, mot de passe faible…) ou « envoi_email ». */
export type ResultatInscription = { ok: true } | { ok: false; code: string; message: string };

export async function inscrireAvecEmail(
  admin: SupabaseClient,
  fournisseur: FournisseurEmail,
  { nom, email, motDePasse, suite }: DonneesInscription,
): Promise<ResultatInscription> {
  const { data, error } = await admin.auth.admin.generateLink({
    type: "signup",
    email,
    password: motDePasse,
    // Seuls le nom et la date d'acceptation des CGU sont transmis ; le rôle est fixé en base (trigger creer_profile).
    options: { data: { nom, cgu_acceptees_le: new Date().toISOString() } },
  });
  if (error || !data.properties || !data.user) {
    return { ok: false, code: error?.code ?? "sans_code", message: error?.message ?? "generateLink sans jeton" };
  }

  const lien =
    `${urlSite()}/auth/confirmer?suite=${encodeURIComponent(suite)}` +
    `&token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=signup`;

  let envoye = false;
  try {
    envoye = (await fournisseur.envoyer({ destinataire: email, objet: t.auth.emailConfirmationObjet, texte: t.auth.emailConfirmationTexte(nom, lien) })).ok;
  } catch (e) {
    console.error("Inscription : envoi de l'email de confirmation :", e instanceof Error ? e.message : e);
  }
  if (!envoye) {
    // Sans email, le compte resterait bloqué (« adresse déjà prise » au nouvel essai) : on l'annule.
    await admin.auth.admin.deleteUser(data.user.id);
    return { ok: false, code: "envoi_email", message: "Envoi de l'email de confirmation impossible" };
  }
  return { ok: true };
}
