import type { NextConfig } from "next";

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL) : null;
// Base locale (supabase start) : next/image refuse par défaut les adresses IP privées.
const supabaseLocal = supabase !== null && ["127.0.0.1", "localhost"].includes(supabase.hostname);
const production = process.env.NODE_ENV === "production";

/**
 * Politique de sécurité du contenu. Next.js insère des scripts en ligne (hydratation) :
 * 'unsafe-inline' reste nécessaire sans nonce ; 'unsafe-eval' seulement en développement (React).
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${production ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${supabase ? ` ${supabase.origin}` : ""}`,
  "font-src 'self'",
  // Envoi direct des photos vers Supabase Storage depuis le navigateur.
  `connect-src 'self'${supabase ? ` ${supabase.origin}` : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(production && !supabaseLocal ? ["upgrade-insecure-requests"] : []),
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  cacheComponents: true,
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: supabase ? [new URL(`${supabase.origin}/storage/v1/object/public/**`)] : [],
    dangerouslyAllowLocalIP: supabaseLocal,
  },
  partialPrefetching: true,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Content-Security-Policy", value: csp },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
          // HTTPS imposé pendant 2 ans, seulement en production (en local, tout est en HTTP).
          ...(production ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }] : []),
        ],
      },
      {
        // Service worker (PWA) : jamais mis en cache, pour que les mises à jour arrivent tout de suite.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
