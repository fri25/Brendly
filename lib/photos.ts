/**
 * Photos stockées dans Supabase Storage (bucket « salons »).
 * En base, on enregistre le CHEMIN (« {salon_id}/modeles/{uuid}.webp »),
 * pas l'URL complète : l'URL publique est reconstruite à l'affichage,
 * ce qui reste valable entre l'environnement local et la production.
 */

export const BUCKET_PHOTOS = "salons";
export const PHOTOS_MAX_PAR_MODELE = 6;

export type DossierPhoto = "modeles" | "coiffeurs" | "salon";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** Vrai si le chemin appartient bien à ce salon et à ce dossier. */
export function estCheminPhotoValide(chemin: string, salonId: string, dossier: DossierPhoto): boolean {
  const re = new RegExp(`^${UUID}/(modeles|coiffeurs|salon)/${UUID}\\.(webp|jpg|png)$`);
  return re.test(chemin) && chemin.startsWith(`${salonId}/${dossier}/`);
}

export function nouveauCheminPhoto(salonId: string, dossier: DossierPhoto, extension: "webp" | "jpg"): string {
  return `${salonId}/${dossier}/${crypto.randomUUID()}.${extension}`;
}

export function urlPhoto(chemin: string | null | undefined): string | null {
  if (!chemin) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${BUCKET_PHOTOS}/${chemin}`;
}
