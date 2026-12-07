import type { MetadataRoute } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { creerClientAdmin } from "@/lib/supabase/admin";
import { urlSite } from "@/lib/site";

/** Salons visibles publiquement (actifs, non suspendus). */
async function salonsPublics(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("sitemap");
  const { data, error } = await creerClientAdmin()
    .from("salons")
    .select("slug, abonnements(statut)")
    .eq("actif", true)
    .limit(50_000);
  // Une erreur ne doit pas produire un sitemap vide mis en cache : on échoue (la version
  // précédente reste servie) et l'erreur apparaît dans les logs Vercel.
  if (error) {
    console.error("Sitemap : lecture des salons impossible :", error);
    throw new Error(`Sitemap : ${error.message}`);
  }
  const slugs = (data ?? [])
    .filter((s) => (s.abonnements as unknown as { statut: string } | null)?.statut !== "suspendu")
    .map((s) => s.slug as string);
  console.info(`Sitemap : ${slugs.length} salon(s) publié(s).`);
  return slugs;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = urlSite();
  const salons = await salonsPublics();
  return [
    { url: base, changeFrequency: "weekly", priority: 1 },
    ...salons.map((slug) => ({ url: `${base}/${slug}`, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...["/cgu", "/confidentialite", "/mentions-legales"].map((p) => ({ url: `${base}${p}`, changeFrequency: "yearly" as const, priority: 0.2 })),
  ];
}
