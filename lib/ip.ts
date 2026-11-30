import "server-only";

import { createHash } from "node:crypto";

/**
 * Adresse IP du visiteur (derrière le proxy de l'hébergeur), puis empreinte
 * salée : l'IP n'est jamais stockée en clair (données personnelles).
 */
export function ipDeLaRequete(headers: Headers): string {
  const transmise = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return transmise || headers.get("x-real-ip") || "inconnue";
}

export function empreinteIp(ip: string): string {
  const sel = process.env.IP_HASH_SALT ?? "";
  return createHash("sha256").update(`${sel}:${ip}`).digest("hex");
}
