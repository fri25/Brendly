/**
 * Génère les icônes de l'application (PWA, favicon, écran d'accueil iOS)
 * à partir d'un seul dessin vectoriel. À relancer si le logo change :
 *   node scripts/generer-icones.mjs
 * Les fichiers produits sont versionnés ; sharp est fourni par Next.js.
 */
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const MARQUE = "#A61E4D"; // framboise : --marque (app/globals.css)

// « B » en tracé (pas de police : rendu identique partout), centré sur 512×512.
// Règle evenodd : les deux contre-formes sont évidées.
const LETTRE = `
  <path fill="#fff" fill-rule="evenodd" d="
    M147 104 H257 C317 104 353 136 353 184 C353 214 337 236 311 246
    C345 256 365 282 365 318 C365 372 325 408 261 408 H147 Z
    M203 152 H251 C279 152 295 166 295 188 C295 210 279 224 251 224 H203 Z
    M203 270 H257 C289 270 307 286 307 312 C307 338 289 360 257 360 H203 Z" />`;

/** Icône « any » : carré arrondi, comme une icône d'application. */
const svgArrondi = (fond = MARQUE) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="${fond}" />${LETTRE}
</svg>`;

/**
 * Icône « maskable » : fond plein bord à bord (Android découpe sa propre forme)
 * et lettre réduite pour rester dans la zone sûre (cercle de 40 % du rayon).
 */
const svgMasquable = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${MARQUE}" />
  <g transform="translate(256 256) scale(0.78) translate(-256 -256)">${LETTRE}</g>
</svg>`;

/** iOS n'applique pas la transparence : fond plein, iOS arrondit lui-même. */
const svgApple = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${MARQUE}" />
  <g transform="translate(256 256) scale(0.86) translate(-256 -256)">${LETTRE}</g>
</svg>`;

const png = (svg, taille) => sharp(Buffer.from(svg)).resize(taille, taille).png({ compressionLevel: 9 }).toBuffer();

/** Fichier .ico contenant des PNG (format accepté par tous les navigateurs actuels). */
async function ico(svg, tailles) {
  const images = await Promise.all(tailles.map((t) => png(svg, t)));
  const entete = Buffer.alloc(6 + 16 * images.length);
  entete.writeUInt16LE(0, 0);
  entete.writeUInt16LE(1, 2); // type : icône
  entete.writeUInt16LE(images.length, 4);
  let decalage = entete.length;
  images.forEach((img, i) => {
    const o = 6 + 16 * i;
    entete.writeUInt8(tailles[i] % 256, o); // 0 = 256
    entete.writeUInt8(tailles[i] % 256, o + 1);
    entete.writeUInt16LE(1, o + 4); // plans
    entete.writeUInt16LE(32, o + 6); // bits par pixel
    entete.writeUInt32LE(img.length, o + 8);
    entete.writeUInt32LE(decalage, o + 12);
    decalage += img.length;
  });
  return Buffer.concat([entete, ...images]);
}

await mkdir("public/icones", { recursive: true });
const fichiers = {
  "public/icones/icone-192.png": await png(svgArrondi(), 192),
  "public/icones/icone-512.png": await png(svgArrondi(), 512),
  "public/icones/icone-masquable-512.png": await png(svgMasquable, 512),
  "app/apple-icon.png": await png(svgApple, 180),
  "app/icon.svg": Buffer.from(svgArrondi().trim() + "\n"),
  "app/favicon.ico": await ico(svgArrondi(), [16, 32, 48]),
};
for (const [chemin, contenu] of Object.entries(fichiers)) {
  await writeFile(chemin, contenu);
  console.log(`${chemin} (${contenu.length} o)`);
}
