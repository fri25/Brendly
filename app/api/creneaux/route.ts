import { connection } from "next/server";
import { Chrono } from "@/lib/chrono";
import type { Creneau } from "@/lib/creneaux";
import { rechercherCreneaux, rechercherJoursDisponibles, rechercherJoursEtCreneaux } from "@/lib/reservation";
import { creerClientAdmin } from "@/lib/supabase/admin";
import { t } from "@/lib/textes";
import { schemaDemandeCreneaux } from "@/lib/validation";

/**
 * GET /api/creneaux?slug=…&date=AAAA-MM-JJ&service=…|modele=…[&coiffeur=…][&token=…]
 * Créneaux libres calculés côté serveur (source de vérité unique).
 * Avec `token` : créneaux pour déplacer ce rendez-vous (même service, même coiffeur).
 * Avec `jours=N` : { disponibles: [dates] }, les jours qui ont au moins un créneau à partir de `date`.
 * Avec `jours=N&premier=1` : { disponibles, date, creneaux } : en plus, le jour à afficher (`date` s'il
 * a des créneaux, sinon le premier jour libre) et ses créneaux. C'est l'appel d'ouverture de l'étape
 * « Date et heure » : une seule requête au lieu de deux à la suite.
 * Chaque réponse porte un en-tête Server-Timing (durée de chaque étape).
 */
export async function GET(request: Request) {
  const chrono = new Chrono();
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
  const entetes = () => {
    chrono.journaliserSiLent(`/api/creneaux${d.jours ? " (jours)" : ""}`);
    return { "Cache-Control": "no-store", "Server-Timing": chrono.entete() };
  };

  if (d.jours && d.premier) {
    const j = await rechercherJoursEtCreneaux(creerClientAdmin(), requete, d.jours, new Date(), chrono);
    if (!j.ok) {
      const statut = j.erreur === "salon_indisponible" || j.erreur === "rdv_introuvable" ? 404 : 400;
      return Response.json({ erreur: t.erreursReservation[j.erreur], code: j.erreur }, { status: statut, headers: entetes() });
    }
    return Response.json({ disponibles: j.valeur.disponibles, date: j.valeur.date, creneaux: versJson(j.valeur.creneaux) }, { headers: entetes() });
  }

  if (d.jours) {
    const j = await rechercherJoursDisponibles(creerClientAdmin(), requete, d.jours, new Date(), chrono);
    if (!j.ok) {
      const statut = j.erreur === "salon_indisponible" || j.erreur === "rdv_introuvable" ? 404 : 400;
      return Response.json({ erreur: t.erreursReservation[j.erreur], code: j.erreur }, { status: statut, headers: entetes() });
    }
    return Response.json({ disponibles: j.valeur }, { headers: entetes() });
  }

  const r = await rechercherCreneaux(creerClientAdmin(), requete, new Date(), chrono);

  if (!r.ok) {
    const statut = r.erreur === "salon_indisponible" || r.erreur === "rdv_introuvable" ? 404 : 400;
    return Response.json({ erreur: t.erreursReservation[r.erreur], code: r.erreur }, { status: statut, headers: entetes() });
  }

  return Response.json({ creneaux: versJson(r.valeur) }, { headers: entetes() });
}

function versJson(creneaux: Creneau[]) {
  return creneaux.map((c) => ({ debut: c.debut.toISOString(), fin: c.fin.toISOString(), coiffeurId: c.coiffeurId }));
}
