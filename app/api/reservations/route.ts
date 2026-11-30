import { after, connection } from "next/server";
import { empreinteIp, ipDeLaRequete } from "@/lib/ip";
import { notifierSansErreur } from "@/lib/notifications";
import { creerReservation, type CodeErreur } from "@/lib/reservation";
import { creerClientAdmin } from "@/lib/supabase/admin";
import { t } from "@/lib/textes";
import { erreursParChamp, schemaDemandeReservation } from "@/lib/validation";

const STATUT_HTTP: Record<CodeErreur, number> = {
  salon_indisponible: 404,
  prestation_inconnue: 400,
  coiffeur_inconnu: 400,
  date_invalide: 400,
  creneau_indisponible: 409,
  creneau_pris: 409,
  trop_de_tentatives: 429,
  trop_de_rendez_vous: 429,
  rdv_introuvable: 404,
  modification_impossible: 409,
  erreur: 500,
};

/**
 * POST /api/reservations : création sécurisée d'un rendez-vous par un client.
 * Le corps est validé par Zod, puis lib/reservation.ts revérifie tout côté serveur.
 */
export async function POST(request: Request) {
  await connection();

  let corps: unknown;
  try {
    corps = await request.json();
  } catch {
    return Response.json({ erreur: "Requête invalide" }, { status: 400 });
  }

  const demande = schemaDemandeReservation.safeParse(corps);
  if (!demande.success) {
    return Response.json({ erreur: "Données invalides", erreurs: erreursParChamp(demande.error) }, { status: 400 });
  }

  const ipHash = empreinteIp(ipDeLaRequete(request.headers));
  const admin = creerClientAdmin();
  const r = await creerReservation(admin, demande.data, ipHash);

  if (!r.ok) {
    return Response.json({ erreur: t.erreursReservation[r.erreur], code: r.erreur }, { status: STATUT_HTTP[r.erreur] });
  }

  const { id, ...reponse } = r.valeur;
  // SMS envoyés après la réponse : le client n'attend pas le fournisseur.
  after(() =>
    notifierSansErreur(admin, [
      [id, "client", reponse.statut === "confirme" ? "confirmation" : "demande"],
      [id, "salon", "nouvelle_reservation"],
    ]),
  );
  return Response.json(reponse, { status: 201 });
}
