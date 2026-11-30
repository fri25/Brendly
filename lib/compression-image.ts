"use client";

/**
 * Compression côté navigateur avant l'envoi (connexions mobiles lentes) :
 * redimensionne à 1600 px maximum et encode en WebP (JPEG si le navigateur
 * ne sait pas encoder le WebP).
 */

const COTE_MAX = 1600;
const QUALITE = 0.8;

export type ImageCompressee = { blob: Blob; extension: "webp" | "jpg" };

export async function compresserImage(fichier: File): Promise<ImageCompressee> {
  const image = await createImageBitmap(fichier, { imageOrientation: "from-image" });
  const echelle = Math.min(1, COTE_MAX / Math.max(image.width, image.height));
  const largeur = Math.round(image.width * echelle);
  const hauteur = Math.round(image.height * echelle);

  const canvas = document.createElement("canvas");
  canvas.width = largeur;
  canvas.height = hauteur;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible");
  ctx.drawImage(image, 0, 0, largeur, hauteur);
  image.close();

  const versBlob = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITE));

  const webp = await versBlob("image/webp");
  if (webp && webp.type === "image/webp") return { blob: webp, extension: "webp" };

  const jpeg = await versBlob("image/jpeg");
  if (!jpeg) throw new Error("Compression impossible");
  return { blob: jpeg, extension: "jpg" };
}
