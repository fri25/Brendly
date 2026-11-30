// Empêche la compilation si ce fichier est importé depuis du code navigateur.
import "server-only";

import { createClient } from "@supabase/supabase-js";

/**
 * Client Supabase « service_role » : CONTOURNE LA RLS.
 * Réservé au code serveur (réservations publiques, cron, webhooks, super-admin).
 * Toute requête doit filtrer explicitement par salon_id.
 */
export function creerClientAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !cle) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY ou NEXT_PUBLIC_SUPABASE_URL manquant.");
  }
  return createClient(url, cle, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
