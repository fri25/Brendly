/**
 * Adresse publique du site, sans « / » final (liens absolus : sitemap, Open Graph, JSON-LD, SMS).
 * Ordre : NEXT_PUBLIC_APP_URL, puis le domaine de production que Vercel fournit
 * automatiquement (VERCEL_PROJECT_PRODUCTION_URL, sans protocole), puis localhost.
 */
export function urlSite(): string {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return (process.env.NEXT_PUBLIC_APP_URL || (vercel ? `https://${vercel}` : "http://localhost:3000")).replace(/\/+$/, "");
}
