/** Adresse publique du site, sans « / » final (liens absolus : sitemap, Open Graph, JSON-LD). */
export function urlSite(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}
