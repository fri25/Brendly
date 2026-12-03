import "server-only";

/**
 * Mot de passe oublié. Le lien est envoyé par NOTRE fournisseur d'email (Gmail).
 * Il porte un jeton à usage unique, vérifié seulement quand le formulaire est
 * envoyé : un logiciel de messagerie qui ouvre le lien ne le consomme pas.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { FournisseurEmail } from "@/lib/email";
import { empreinteIp } from "@/lib/ip";
import { urlApp } from "@/lib/notifications";
import { t } from "@/lib/textes";

export const LIMITE_PAR_EMAIL_HEURE = 3;
export const LIMITE_PAR_IP_HEURE = 10;

/** À ne pas révéler au visiteur : il ne doit pas savoir si le compte existe. */
export type ResultatDemande = "envoye" | "inconnu" | "limite" | "echec";

export async function envoyerLienMotDePasse(
  admin: SupabaseClient,
  email: string,
  ipHash: string,
  fournisseur: FournisseurEmail,
): Promise<ResultatDemande> {
  const emailHash = empreinteIp(email);
  const depuis = new Date(Date.now() - 3600_000).toISOString();
  const compter = (colonne: "email_hash" | "ip_hash", valeur: string) =>
    admin.from("demandes_mot_de_passe").select("id", { count: "exact", head: true }).eq(colonne, valeur).gte("created_at", depuis);
  const [parEmail, parIp] = await Promise.all([compter("email_hash", emailHash), compter("ip_hash", ipHash)]);
  if (parEmail.error || parIp.error) return "echec";
  if ((parEmail.count ?? 0) >= LIMITE_PAR_EMAIL_HEURE || (parIp.count ?? 0) >= LIMITE_PAR_IP_HEURE) return "limite";
  const { error: erreurJournal } = await admin.from("demandes_mot_de_passe").insert({ email_hash: emailHash, ip_hash: ipHash });
  if (erreurJournal) return "echec";

  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email });
  if (error || !data.properties) return error?.code === "user_not_found" ? "inconnu" : "echec";

  const lien = `${urlApp()}/mot-de-passe/nouveau?jeton=${encodeURIComponent(data.properties.hashed_token)}`;
  const r = await fournisseur.envoyer({ destinataire: email, objet: t.motDePasse.emailObjet, texte: t.motDePasse.emailTexte(lien) });
  return r.ok ? "envoye" : "echec";
}

export type ResultatChangement = "ok" | "lien_invalide" | "refuse";

/** `client` : client Supabase du visiteur ; il se retrouve connecté en cas de réussite. */
export async function changerMotDePasse(client: SupabaseClient, jeton: string, motDePasse: string): Promise<ResultatChangement> {
  const { error } = await client.auth.verifyOtp({ type: "recovery", token_hash: jeton });
  if (error) return "lien_invalide";

  const { error: refus } = await client.auth.updateUser({ password: motDePasse });
  // Même mot de passe qu'avant : il est déjà en place, rien à changer.
  if (refus && refus.code !== "same_password") {
    await client.auth.signOut();
    return "refuse";
  }
  // Les autres appareils connectés (éventuellement à un intrus) sont déconnectés.
  await client.auth.signOut({ scope: "others" });
  return "ok";
}
