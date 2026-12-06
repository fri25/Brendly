import "server-only";

import { updateTag } from "next/cache";

/**
 * Rafraîchit la vitrine publique d'un salon (lib/vitrine.ts) après une
 * modification dans le dashboard. À appeler depuis une Server Action.
 */
export function invaliderVitrine(salonId: string) {
  updateTag(`salon:${salonId}`);
}

/** Pour un slug qui vient d'apparaître (création de salon). */
export function invaliderSlug(slug: string) {
  updateTag(`vitrine:${slug}`);
}

/** Prix et durée d'essai affichés sur la page d'accueil (app/page.tsx). */
export function invaliderTarifs() {
  updateTag("tarifs");
}
