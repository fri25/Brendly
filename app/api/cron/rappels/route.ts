import { connection } from "next/server";
import { autoriserCron, executerTachesPlanifiees } from "@/lib/cron";
import { creerClientAdmin } from "@/lib/supabase/admin";

/**
 * GET /api/cron/rappels : rappels, demandes d'avis, relance des SMS en échec,
 * purge du journal anti-spam. À appeler toutes les 15 minutes avec
 * l'en-tête « Authorization: Bearer CRON_SECRET » (format de Vercel Cron).
 * En local : `npm run cron`.
 */
export async function GET(request: Request) {
  await connection();
  if (!autoriserCron(request.headers.get("authorization"))) {
    return Response.json({ erreur: "Non autorisé" }, { status: 401 });
  }

  const bilan = await executerTachesPlanifiees(creerClientAdmin());
  return Response.json(bilan, { headers: { "Cache-Control": "no-store" } });
}
