/**
 * Génère les icônes de l'application (PWA, favicon, écran d'accueil iOS)
 * à partir d'un seul dessin vectoriel. À relancer si le logo change :
 *   node scripts/generer-icones.mjs
 * Les fichiers produits sont versionnés ; sharp est fourni par Next.js.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const MARQUE = "#2D026A"; // violet de la charte : --marque (app/globals.css)

// Pictogramme officiel, déclinaison blanc + orange pour fond violet
// (LIVRABLES/SVG/Icon 02.svg, viewBox 467,67 × 484). Les classes du fichier
// d'export sont remplacées par des couleurs en dur : rendu identique partout.
const source = await readFile("LIVRABLES/SVG/Icon 02.svg", "utf8");
const traces = [...source.matchAll(/<path class="cls-(\d)" d="([^"]+)"\/>/g)]
  .map(([, cls, d]) => `<path fill="${cls === "1" ? "#FEA52B" : "#FFFFFF"}" d="${d}" />`)
  .join("");
if (!traces) throw new Error("Pictogramme introuvable dans LIVRABLES/SVG/Icon 02.svg");

/** Pictogramme centré dans 512×512, sa hauteur valant `part` du côté. */
const LETTRE_A = (part) => {
  const e = (512 * part) / 484;
  return `<g transform="translate(${(512 - 467.67 * e) / 2} ${(512 - 484 * e) / 2}) scale(${e})">${traces}</g>`;
};

/** Icône « any » : carré arrondi, comme une icône d'application. */
const svgArrondi = (fond = MARQUE) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="${fond}" />${LETTRE_A(0.6)}
</svg>`;

/**
 * Icône « maskable » : fond plein bord à bord (Android découpe sa propre forme)
 * et pictogramme réduit pour rester dans la zone sûre (cercle de 40 % du rayon).
 */
const svgMasquable = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${MARQUE}" />
  ${LETTRE_A(0.5)}
</svg>`;

/** iOS n'applique pas la transparence : fond plein, iOS arrondit lui-même. */
const svgApple = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${MARQUE}" />
  ${LETTRE_A(0.58)}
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
