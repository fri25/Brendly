import "server-only";

import { notFound } from "next/navigation";
import { exigerUtilisateur } from "@/lib/auth";

/**
 * Accès à l'espace /admin : réservé au rôle super_admin (vérifié en base,
 * jamais côté client). Pour tout autre utilisateur, l'espace n'existe pas (404).
 * À appeler dans chaque page et chaque Server Action de /admin.
 */
export async function exigerSuperAdmin() {
  const utilisateur = await exigerUtilisateur();
  if (utilisateur.role !== "super_admin") notFound();
  return utilisateur;
}
