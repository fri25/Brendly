import type { Plage } from "@/lib/horaires";
import { urlPhoto } from "@/lib/photos";
import { urlSite } from "@/lib/site";
import type { Vitrine } from "@/lib/vitrine";

const JOURS_SCHEMA = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * Données structurées schema.org « HairSalon » d'une page salon : nom, adresse, horaires,
 * note moyenne. Permet aux moteurs de recherche d'afficher une fiche enrichie.
 */
export function jsonLdSalon(vitrine: Vitrine, plages: Plage[]): Record<string, unknown> {
  const { salon, avis, services } = vitrine;
  const url = `${urlSite()}/${salon.slug}`;
  const images = [urlPhoto(salon.couverture_url), urlPhoto(salon.logo_url)].filter(Boolean);
  const prix = services.map((s) => s.prix).filter((p) => p > 0);

  return {
    "@context": "https://schema.org",
    "@type": "HairSalon",
    "@id": url,
    name: salon.nom,
    url,
    ...(salon.description ? { description: salon.description } : {}),
    ...(images.length ? { image: images } : {}),
    ...(salon.telephone ? { telephone: salon.telephone } : {}),
    address: {
      "@type": "PostalAddress",
      ...(salon.adresse ? { streetAddress: salon.adresse } : {}),
      ...(salon.ville ? { addressLocality: salon.ville } : {}),
      addressCountry: "BJ",
    },
    ...(plages.length
      ? {
          openingHoursSpecification: plages.map((p) => ({
            "@type": "OpeningHoursSpecification",
            dayOfWeek: `https://schema.org/${JOURS_SCHEMA[p.jour]}`,
            opens: p.debut,
            closes: p.fin,
          })),
        }
      : {}),
    ...(prix.length ? { priceRange: `${Math.min(...prix)} – ${Math.max(...prix)} ${salon.devise}` } : {}),
    ...(avis.moyenne !== null && avis.nombre > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number(avis.moyenne.toFixed(1)),
            reviewCount: avis.nombre,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
  };
}

/** Sérialisation sûre dans une balise <script> (aucun « </script> » possible). */
export function serialiserJsonLd(donnees: Record<string, unknown>): string {
  return JSON.stringify(donnees).replace(/</g, "\u003c");
}
