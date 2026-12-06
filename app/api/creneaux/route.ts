import { connection } from "next/server";
import { rechercherCreneaux, rechercherJoursDisponibles } from "@/lib/reservation";
import { creerClientAdmin } from "@/lib/supabase/admin";
import { t } from "@/lib/textes";
import { schemaDemandeCreneaux } from "@/lib/validation";

/**
 * GET /api/creneaux?slug=…&date=AAAA-MM-JJ&service=…|modele=…[&coiffeur=…][&token=…]
 * Créneaux libres calculés côté serveur (source de vérité unique).
 * Avec `token` : créneaux pour déplacer ce rendez-vous (même service, même coiffeur).
 * Avec `jours=N` : { disponibles: [dates] }, les jours qui ont au moins un créneau à partir de `date`.
 */
export async function GET(request: Request) {
  await connection();
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const demande = schemaDemandeCreneaux.safeParse(params);
  if (!demande.success) return Response.json({ erreur: "Paramètres invalides" }, { status: 400 });

  const d = demande.data;
  const requete = {
    slug: d.slug,
    serviceId: d.service,
    modeleId: d.modele,
    coiffeurId: d.coiffeur,
    date: d.date,
    token: d.token,
  };

  if (d.jours) {
    const j = await rechercherJoursDisponibles(creerClientAdmin(), requete, d.jours);
    if (!j.ok) {
      const statut = j.erreur === "salon_indisponible" || j.erreur === "rdv_introuvable" ? 404 : 400;
      return Response.json({ erreur: t.erreursReservation[j.erreur], code: j.erreur }, { status: statut });
    }
    return Response.json({ disponibles: j.valeur }, { headers: { "Cache-Control": "no-store" } });
  }

  const r = await rechercherCreneaux(creerClientAdmin(), requete);

  if (!r.ok) {
    const statut = r.erreur === "salon_indisponible" || r.erreur === "rdv_introuvable" ? 404 : 400;
    return Response.json({ erreur: t.erreursReservation[r.erreur], code: r.erreur }, { status: statut });
  }

  return Response.json(
    { creneaux: r.valeur.map((c) => ({ debut: c.debut.toISOString(), fin: c.fin.toISOString(), coiffeurId: c.coiffeurId })) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
