import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { creerClientServeur } from "@/lib/supabase/server";

export type UtilisateurCourant = {
  id: string;
  email: string | null;
  nom: string;
  role: "super_admin" | "proprietaire" | "coiffeur" | "client";
};

/**
 * Couche d'accès : renvoie l'utilisateur connecté (vérifié auprès de Supabase Auth)
 * et son profile, ou redirige vers /connexion.
 * À appeler dans chaque Server Component / Server Action protégé.
 */
export const exigerUtilisateur = cache(async (): Promise<UtilisateurCourant> => {
  const supabase = await creerClientServeur();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/connexion");

  const { data: profile } = await supabase
    .from("profiles")
    .select("nom, role")
    .eq("id", data.user.id)
    .single();

  return {
    id: data.user.id,
    email: data.user.email ?? null,
    nom: profile?.nom ?? "",
    role: (profile?.role ?? "client") as UtilisateurCourant["role"],
  };
});
