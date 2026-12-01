import { connection } from "next/server";
import { genererIcs } from "@/lib/calendrier";
import { urlApp } from "@/lib/notifications";
import { rdvParToken } from "@/lib/reservation";
import { creerClientAdmin } from "@/lib/supabase/admin";

/** GET /{slug}/rdv/{token}/calendrier : fichier .ics du rendez-vous (« Ajouter à mon agenda »). */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string; token: string }> }) {
  await connection();
  const { slug, token } = await params;
  const rdv = await rdvParToken(creerClientAdmin(), slug, token);
  if (!rdv || rdv.statut === "annule") return new Response("Rendez-vous introuvable", { status: 404 });

  const ics = genererIcs({
    uid: token,
    debut: rdv.debut,
    fin: rdv.fin,
    titre: `${rdv.service} · ${rdv.salon.nom}`,
    lieu: [rdv.salon.adresse, rdv.salon.ville].filter(Boolean).join(", ") || null,
    description: `Avec ${rdv.coiffeur}.`,
    url: `${urlApp()}/${slug}/rdv/${token}`,
  });

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="rendez-vous-${slug}.ics"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
