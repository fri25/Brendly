import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Proxy (ex-middleware en Next 16) :
 *  1. rafraîchit la session Supabase (cookies) à chaque requête ;
 *  2. contrôle optimiste : /dashboard et /admin exigent une session.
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

  return response;
}

export const config = {
  matcher: [
    // Tout sauf les fichiers statiques, les images et les fichiers de la PWA (sans session).
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|hors-ligne\\.html|.*\\.webmanifest$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
