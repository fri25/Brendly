import { revalidateTag } from "next/cache";
import { connection } from "next/server";
import { mettreAJourAbonnements } from "@/lib/abonnement-serveur";
import { autoriserCron } from "@/lib/cron";
import { creerClientAdmin } from "@/lib/supabase/admin";

/**
 * GET /api/cron/abonnements : chaque nuit, fait évoluer les statuts
 * (essai/actif → en retard → suspendu) et envoie les rappels d'échéance J-3.
 * En-tête « Authorization: Bearer CRON_SECRET ». En local : `npm run cron`.
 */
export async function GET(request: Request) {
  await connection();
  if (!autoriserCron(request.headers.get("authorization"))) {
    return Response.json({ erreur: "Non autorisé" }, { status: 401 });
  }

  const bilan = await mettreAJourAbonnements(creerClientAdmin());

  // Salon suspendu : la page publique doit disparaître tout de suite (pas de contenu périmé servi).
  for (const salonId of bilan.suspendus) revalidateTag(`salon:${salonId}`, { expire: 0 });

  return Response.json(bilan, { headers: { "Cache-Control": "no-store" } });
}
