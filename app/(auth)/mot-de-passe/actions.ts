"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { fournisseurEmail } from "@/lib/email";
import { empreinteIp, ipDeLaRequete } from "@/lib/ip";
import { changerMotDePasse, envoyerLienMotDePasse } from "@/lib/mot-de-passe";
import { creerClientAdmin } from "@/lib/supabase/admin";
import { creerClientServeur } from "@/lib/supabase/server";
import { t } from "@/lib/textes";
import { erreursParChamp, schemaMotDePasseOublie, schemaNouveauMotDePasse, texte } from "@/lib/validation";
import type { EtatFormulaire } from "../actions";

export async function demanderLien(_: EtatFormulaire, formData: FormData): Promise<EtatFormulaire> {
  const valeurs = { email: texte(formData, "email") };
  const res = schemaMotDePasseOublie.safeParse(valeurs);
  if (!res.success) return { erreurs: erreursParChamp(res.error), valeurs };

  const fournisseur = fournisseurEmail();
  if (!fournisseur) return { message: t.motDePasse.indisponible, valeurs };

  const ipHash = empreinteIp(ipDeLaRequete(await headers()));
  // Après la réponse : ni le message ni sa durée ne disent si le compte existe.
  after(async () => {
    try {
      const r = await envoyerLienMotDePasse(creerClientAdmin(), res.data.email, ipHash, fournisseur);
      if (r === "echec") console.error("Mot de passe oublié : envoi impossible");
    } catch (e) {
      console.error("Mot de passe oublié :", e instanceof Error ? e.message : e);
    }
  });
  return { succes: t.motDePasse.lienEnvoye };
}

export async function definirMotDePasse(_: EtatFormulaire, formData: FormData): Promise<EtatFormulaire> {
  const res = schemaNouveauMotDePasse.safeParse({
    jeton: texte(formData, "jeton"),
    motDePasse: texte(formData, "motDePasse"),
    confirmation: texte(formData, "confirmation"),
  });
  if (!res.success) {
    const erreurs = erreursParChamp(res.error);
    return erreurs.jeton ? { message: t.motDePasse.lienInvalide } : { erreurs };
  }

  const r = await changerMotDePasse(await creerClientServeur(), res.data.jeton, res.data.motDePasse);
  if (r === "lien_invalide") return { message: t.motDePasse.lienInvalide };
  if (r === "refuse") return { message: t.motDePasse.refuse };
  redirect("/dashboard");
}
