import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { creerClientServeur } from "@/lib/supabase/server";

/** N'accepte qu'un chemin interne (pas de redirection vers un autre site). */
function cheminSur(suite: string | null): string {
  return suite && suite.startsWith("/") && !suite.startsWith("//") ? suite : "/dashboard";
}

/**
 * Lien de confirmation d'inscription (supabase/templates/confirmation.html) :
 *   /auth/confirmer?suite=/dashboard/salons/nouveau&token_hash=…&type=email
 * Le jeton est vérifié côté serveur, ce qui ouvre la session dans ce navigateur.
 * Si le lien a déjà servi (ouvert par un antivirus de messagerie, double clic…),
 * l'adresse est quand même confirmée : on renvoie vers la connexion avec un mot d'explication.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const jeton = params.get("token_hash");
  const type = (params.get("type") ?? "email") as EmailOtpType;
  const suite = cheminSur(params.get("suite"));

  if (jeton) {
    const supabase = await creerClientServeur();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: jeton });
    if (!error) return NextResponse.redirect(new URL(suite, request.url));
  }

  const connexion = new URL("/connexion", request.url);
  connexion.searchParams.set("suite", suite);
  connexion.searchParams.set("lien", "invalide");
  return NextResponse.redirect(connexion);
}
