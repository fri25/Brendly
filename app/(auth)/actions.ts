"use server";

import { urlSite } from "@/lib/site";
import { redirect } from "next/navigation";
import { fournisseurEmail } from "@/lib/email";
import { inscrireAvecEmail } from "@/lib/inscription";
import { creerClientAdmin } from "@/lib/supabase/admin";
import { creerClientServeur } from "@/lib/supabase/server";
import { erreursParChamp, schemaConnexion, schemaInscription } from "@/lib/validation";
import { t } from "@/lib/textes";

export type EtatFormulaire = {
  erreurs?: Record<string, string>;
  message?: string;
  succes?: string;
  valeurs?: Record<string, string>;
};

/** Ne suit que des chemins internes (évite les redirections ouvertes). */
function cheminSur(suite: FormDataEntryValue | null): string {
  const s = typeof suite === "string" ? suite : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/dashboard";
}

export async function inscrire(_: EtatFormulaire, formData: FormData): Promise<EtatFormulaire> {
  const brut = {
    nom: String(formData.get("nom") ?? ""),
    email: String(formData.get("email") ?? ""),
    motDePasse: String(formData.get("motDePasse") ?? ""),
    cgu: formData.get("cgu") === "on",
  };
  const valeurs = { nom: brut.nom, email: brut.email };
  const suite = formData.get("suite") ? cheminSur(formData.get("suite")) : null;

  const res = schemaInscription.safeParse(brut);
  if (!res.success) return { erreurs: erreursParChamp(res.error), valeurs };

  const destination = suite ?? "/dashboard/salons/nouveau";

  // Production : l'email de confirmation part par notre Gmail (lib/inscription.ts), pas par Supabase.
  const fournisseur = fournisseurEmail();
  if (fournisseur) {
    const r = await inscrireAvecEmail(creerClientAdmin(), fournisseur, {
      nom: res.data.nom,
      email: res.data.email,
      motDePasse: res.data.motDePasse,
      suite: destination,
    });
    if (r.ok) return { succes: t.auth.verifierEmail };
    // Trace côté serveur (logs Vercel) pour diagnostiquer : code et message seulement, jamais l'email.
    console.error("Inscription :", r.code, r.message);
    return { message: messageErreurInscription(r.code, r.message), valeurs };
  }

  // Sans Gmail (développement local) : Supabase envoie lui-même l'email (Mailpit).
  const supabase = await creerClientServeur();
  const { data, error } = await supabase.auth.signUp({
    email: res.data.email,
    password: res.data.motDePasse,
    options: {
      // Seuls le nom et la date d'acceptation des CGU sont transmis ; le rôle est fixé en base (trigger creer_profile).
      data: { nom: res.data.nom, cgu_acceptees_le: new Date().toISOString() },
      // Après confirmation de l'email, on reprend là où l'utilisateur allait (ex. une invitation).
      // Le lien de l'email (supabase/templates/confirmation.html) y ajoute le jeton : voir app/auth/confirmer.
      emailRedirectTo: `${urlSite()}/auth/confirmer?suite=${encodeURIComponent(destination)}`,
    },
  });

  if (error) {
    // Trace côté serveur (logs Vercel) pour diagnostiquer : code et statut seulement, jamais l'email.
    console.error("Inscription :", error.code ?? "sans_code", error.status ?? "", error.message);
    return { message: messageErreurInscription(error.code, error.message), valeurs };
  }

  // Confirmation d'email activée (production) : pas encore de session.
  if (!data.session) return { succes: t.auth.verifierEmail };

  // Sans destination précise, un nouveau compte crée d'abord son salon.
  redirect(destination);
}

/**
 * Erreurs Supabase Auth les plus fréquentes à l'inscription, traduites pour l'utilisateur.
 * En production, la cause n° 1 est l'envoi de l'email de confirmation : sans SMTP personnalisé,
 * Supabase n'écrit qu'aux membres de l'équipe et limite le nombre d'emails par heure.
 */
function messageErreurInscription(code: string | undefined, message: string): string {
  switch (code) {
    case "user_already_exists":
    case "email_exists":
      return t.auth.erreurEmailPris;
    case "weak_password":
      return t.auth.erreurMotDePasseFaible;
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return t.auth.erreurTropDeTentatives;
    case "email_address_not_authorized":
    case "envoi_email":
      return t.auth.erreurEnvoiEmail;
    case "signup_disabled":
    case "email_provider_disabled":
      return t.auth.inscriptionsFermees;
  }
  // Échec d'envoi SMTP : Supabase renvoie une erreur 500 sans code précis.
  if (/confirmation email|sending.*email|smtp/i.test(message)) return t.auth.erreurEnvoiEmail;
  return t.auth.erreurGenerique;
}

export async function connecter(_: EtatFormulaire, formData: FormData): Promise<EtatFormulaire> {
  const brut = {
    email: String(formData.get("email") ?? ""),
    motDePasse: String(formData.get("motDePasse") ?? ""),
  };
  const valeurs = { email: brut.email };

  const res = schemaConnexion.safeParse(brut);
  if (!res.success) return { erreurs: erreursParChamp(res.error), valeurs };

  const supabase = await creerClientServeur();
  const { error } = await supabase.auth.signInWithPassword({
    email: res.data.email,
    password: res.data.motDePasse,
  });
  if (error) {
    const nonConfirme = error.code === "email_not_confirmed";
    return { message: nonConfirme ? t.auth.emailNonConfirme : t.auth.erreurIdentifiants, valeurs };
  }

  redirect(cheminSur(formData.get("suite")));
}

export async function deconnecter() {
  const supabase = await creerClientServeur();
  await supabase.auth.signOut();
  redirect("/connexion");
}
