import type { MetadataRoute } from "next";
import { urlSite } from "@/lib/site";

/** Pages publiques indexables ; espaces privés et liens personnels exclus. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/dashboard", "/admin", "/api/", "/auth/", "/invitation/", "/mot-de-passe", "/r/", "/a/", "/*/rdv/", "/*/avis/"],
    },
    sitemap: `${urlSite()}/sitemap.xml`,
  };
}
