"use server";

import { redirect } from "next/navigation";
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

  const supabase = await creerClientServeur();
  const { data, error } = await supabase.auth.signUp({
    email: res.data.email,
    password: res.data.motDePasse,
    options: {
      // Seuls le nom et la date d'acceptation des CGU sont transmis ; le rôle est fixé en base (trigger creer_profile).
      data: { nom: res.data.nom, cgu_acceptees_le: new Date().toISOString() },
      // Après confirmation de l'email, on reprend là où l'utilisateur allait (ex. une invitation).
      // Le lien de l'email (supabase/templates/confirmation.html) y ajoute le jeton : voir app/auth/confirmer.
      emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/auth/confirmer?suite=${encodeURIComponent(suite ?? "/dashboard/salons/nouveau")}`,
    },
  });

  if (error) {
    const dejaPris = error.code === "user_already_exists" || error.code === "email_exists";
    return { message: dejaPris ? t.auth.erreurEmailPris : t.auth.erreurGenerique, valeurs };
  }

  // Confirmation d'email activée (production) : pas encore de session.
  if (!data.session) return { succes: t.auth.verifierEmail };

  // Sans destination précise, un nouveau compte crée d'abord son salon.
  redirect(suite ?? "/dashboard/salons/nouveau");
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
