import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { creerClientAdmin } from "@/lib/supabase/admin";
import { estSlugValide } from "@/lib/slug";

/**
 * Proxy (ex-middleware en Next 16) :
 *  1. rafraîchit la session Supabase (cookies) à chaque requête ;
 *  2. contrôle optimiste : /dashboard et /admin exigent une session ;
 *  3. adresse /{slug} sans salon : vraie réponse 404 (voir salonExiste).
 * La vraie autorisation reste dans la RLS et dans chaque Server Action.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesASet) {
          for (const { name, value } of cookiesASet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesASet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // Ne rien intercaler entre la création du client et cet appel (recommandation Supabase).
  const { data } = await supabase.auth.getClaims();
  const connecte = Boolean(data?.claims?.sub);

  const chemin = request.nextUrl.pathname;
  const zoneProtegee = chemin.startsWith("/dashboard") || chemin.startsWith("/admin");
  const pageAuth = chemin === "/connexion" || chemin === "/inscription";

  if (zoneProtegee && !connecte) {
    const url = request.nextUrl.clone();
    url.pathname = "/connexion";
    url.search = "";
    url.searchParams.set("suite", chemin);
    return NextResponse.redirect(url);
  }

  if (pageAuth && connecte) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  const premier = chemin.split("/")[1] ?? "";
  if (estSlugValide(premier) && !ROUTES_HORS_SALON.has(premier) && !(await salonExiste(premier))) {
    return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404, headers: response.headers });
  }

  return response;
}

/**
 * Premiers segments servis par une route de l'application mais absents de SLUGS_RESERVES
 * (lib/slug.ts). Toute nouvelle route racine doit être ajoutée à SLUGS_RESERVES, sinon
 * le proxy la prendrait pour un salon inconnu et répondrait 404.
 */
const ROUTES_HORS_SALON = new Set(["opengraph-image"]);

/** Slugs connus, gardés quelques minutes : seuls les slugs existants sont mémorisés. */
const SALONS_CONNUS = new Map<string, number>();
const DUREE_MEMOIRE_MS = 5 * 60_000;

/**
 * Avec Cache Components, la page /[slug] commence à répondre (statut 200) avant de savoir si
 * le salon existe : notFound() n'affiche alors que la page 404, avec un statut 200.
 * Le proxy tranche avant le rendu. Un salon inactif ou suspendu existe toujours ici :
 * ses liens de rendez-vous restent valides, la vitrine affiche elle-même la page 404.
 */
async function salonExiste(slug: string): Promise<boolean> {
  const expiration = SALONS_CONNUS.get(slug);
  if (expiration && expiration > Date.now()) return true;
  const { data, error } = await creerClientAdmin().from("salons").select("id").eq("slug", slug).maybeSingle();
  if (error) return true; // En cas de doute, laisser la page décider.
  if (data) SALONS_CONNUS.set(slug, Date.now() + DUREE_MEMOIRE_MS);
  return Boolean(data);
}

export const config = {
  matcher: [
    // Tout sauf les fichiers statiques, les images et les fichiers de la PWA (sans session).
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|hors-ligne\\.html|.*\\.webmanifest$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
