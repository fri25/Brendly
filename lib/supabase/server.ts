import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Client Supabase côté serveur (Server Components, Server Actions, Route Handlers).
 * Agit au nom de l'utilisateur connecté (cookies de session) : soumis à la RLS.
 */
export async function creerClientServeur() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesASet) {
          try {
            for (const { name, value, options } of cookiesASet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Appelé depuis un Server Component : écriture impossible, sans gravité
            // car le proxy (proxy.ts) rafraîchit la session à chaque requête.
          }
        },
      },
    },
  );
}
