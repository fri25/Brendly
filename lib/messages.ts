/**
 * Textes des SMS.
 *
 * Coût : un SMS en alphabet GSM-7 contient 160 caractères (153 par segment
 * au-delà). Un seul caractère hors GSM-7 (ê, â, î, ô, ç…) bascule tout le
 * message en UCS-2 : 70 caractères seulement, donc 2 à 3 fois plus cher.
 * Tous les messages passent donc par versGsm7(). é, è, à, ù et É font partie
 * de GSM-7 et sont conservés.
 */
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";

// Alphabet GSM 03.38 de base (sans la table d'extension, qui compte double).
const GSM7 =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const ALPHABET = new Set(GSM7);

const REMPLACEMENTS: Record<string, string> = {
  â: "a", ê: "e", î: "i", ô: "o", û: "u", ë: "e", ï: "i", ÿ: "y", ç: "c",
  À: "A", Â: "A", È: "E", Ê: "E", Ë: "E", Î: "I", Ï: "I", Ô: "O", Ù: "U", Û: "U", Ÿ: "Y",
  œ: "oe", Œ: "OE",
  "’": "'", "‘": "'", "“": '"', "”": '"', "«": '"', "»": '"',
  "–": "-", "—": "-", "…": "...", " ": " ", " ": " ",
};

/** Convertit un texte pour qu'il reste entièrement en GSM-7. */
export function versGsm7(texte: string): string {
  let res = "";
  for (const c of texte) {
    if (ALPHABET.has(c)) res += c;
    else if (REMPLACEMENTS[c] !== undefined) res += REMPLACEMENTS[c];
    else {
      // Dernier recours : lettre sans accent, sinon le caractère est retiré.
      const base = c.normalize("NFD").replace(/[̀-ͯ]/g, "");
      res += [...base].filter((x) => ALPHABET.has(x)).join("");
    }
  }
  return res;
}

export function estGsm7(texte: string): boolean {
  return [...texte].every((c) => ALPHABET.has(c));
}

/** Nombre de SMS facturés (GSM-7 : 160, puis 153 par segment). */
export function nombreSegments(texte: string): number {
  const n = [...texte].length;
  return n <= 160 ? 1 : Math.ceil(n / 153);
}

// -----------------------------------------------------------------------------
// Modèles
// -----------------------------------------------------------------------------

export type ContexteMessage = {
  salon: string;
  fuseau: string;
  debut: string; // ISO
  service: string;
  coiffeur?: string;
  client?: string;
  lien?: string;
};

/** « lun. 14/01 à 09:00 » dans le fuseau du salon. */
function quand(c: ContexteMessage): string {
  return formatInTimeZone(c.debut, c.fuseau, "EEE dd/MM 'à' HH:mm", { locale: fr });
}

const ELLIPSE = "…";

/** Coupe avant la première parenthèse ouverte et jamais refermée : « Tresses (longues » → « Tresses ». */
function sansParentheseOuverte(s: string): string {
  const ouvertes: number[] = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "(") ouvertes.push(i);
    else if (s[i] === ")") ouvertes.pop();
  }
  return ouvertes.length ? s.slice(0, ouvertes[0]) : s;
}

/** Retire espaces et ponctuation laissés en bout de coupe (« - », « , », « . »…), sauf une parenthèse fermante. */
function sansPonctuationFinale(s: string): string {
  return s.replace(/[^\p{L}\p{N})]+$/u, "");
}

/**
 * Raccourcit un nom (salon, service…) à `max` caractères, points de suspension compris.
 * Coupe au dernier mot entier puis ajoute « … » ; ne laisse jamais de parenthèse
 * ouverte ni de ponctuation orpheline :
 *   « Tresses africaines (test) » (20) → « Tresses africaines… »
 *   « Tresses (longues avec mèches) » (20) → « Tresses… »
 * En SMS, « … » devient « ... » (versGsm7) : les longueurs des gabarits en tiennent compte.
 */
export function court(texte: string | undefined, max = 30): string {
  if (!texte) return "";
  const t = texte.trim().replace(/\s+/g, " ");
  if (t.length <= max) return t;

  let coupe = t.slice(0, max - ELLIPSE.length);
  const espace = coupe.lastIndexOf(" ");
  // Mot coupé au milieu : on revient au dernier mot entier (sauf mot unique très long).
  if (t[coupe.length] !== " " && espace >= max / 2) coupe = coupe.slice(0, espace);
  coupe = sansPonctuationFinale(sansParentheseOuverte(coupe));
  if (!coupe) coupe = sansPonctuationFinale(t.slice(0, max - ELLIPSE.length)).replace(/[()]/g, "");
  return `${coupe}${ELLIPSE}`;
}

// Chaque message client tient en UN SMS (tests/messages.test.ts) : le nom du salon est
// limité à 24 caractères et le service prend toute la place restante (tenir()).
// Le service est précédé d'un tiret plutôt que mis entre parenthèses : un nom qui
// contient lui-même des parenthèses reste lisible.
// « demande reçue » garde son accent en email ; en SMS, versGsm7 l'écrit « recue »
// (le ç n'existe pas en GSM-7 et ferait passer le message en UCS-2, 2 à 3 fois plus cher).
const LIMITE_SMS = 160;
const SALON = 24;

/** Ajoute le point final, sauf après « … » (pas de « …. »). */
function point(texte: string): string {
  return texte.endsWith(ELLIPSE) ? texte : `${texte}.`;
}

/** Plus long nom de service (40 caractères au plus) qui garde le message dans un seul SMS. */
function tenir(construire: (service: string) => string, service: string): string {
  for (let n = 40; n > 8; n--) {
    const texte = construire(court(service, n));
    if ([...versGsm7(texte)].length <= LIMITE_SMS) return texte;
  }
  return construire(court(service, 8));
}

export const MESSAGES = {
  demande: (c: ContexteMessage) =>
    tenir((v) => `${court(c.salon, SALON)} : demande reçue, RDV le ${quand(c)} – ${point(v)} Le salon va confirmer. Suivi : ${c.lien}`, c.service),
  confirmation: (c: ContexteMessage) =>
    tenir((v) => `${court(c.salon, SALON)} : RDV confirmé le ${quand(c)} – ${point(v)} Annuler ou déplacer : ${c.lien}`, c.service),
  rappel: (c: ContexteMessage) =>
    tenir((v) => `Rappel : RDV le ${quand(c)} chez ${court(c.salon, SALON)} – ${point(v)} Annuler ou déplacer : ${c.lien}`, c.service),
  annulation_client: (c: ContexteMessage) =>
    `${court(c.salon, SALON)} : votre RDV du ${quand(c)} est annulé. Pour reprendre RDV, contactez le salon.`,
  deplacement_client: (c: ContexteMessage) =>
    tenir((v) => `${court(c.salon, SALON)} : votre RDV est déplacé au ${quand(c)} – ${point(v)} Détails : ${c.lien}`, c.service),
  avis: (c: ContexteMessage) =>
    `Merci pour votre visite chez ${court(c.salon, SALON)} ! Donnez votre avis en 1 minute : ${c.lien}`,
  nouvelle_reservation_salon: (c: ContexteMessage) =>
    point(`Brendly : nouveau RDV ${court(c.client, 25)} le ${quand(c)}, ${court(c.service)}${c.coiffeur ? ` avec ${court(c.coiffeur, 20)}` : ""}`),
  annulation_salon: (c: ContexteMessage) =>
    point(`Brendly : RDV annulé par le client : ${court(c.client, 25)} le ${quand(c)}, ${court(c.service)}`),
  deplacement_salon: (c: ContexteMessage) =>
    point(`Brendly : RDV déplacé par le client : ${court(c.client, 25)}, désormais le ${quand(c)}, ${court(c.service)}`),
} as const;

export type CleMessage = keyof typeof MESSAGES;

/** Rappel d'échéance au salon, 3 jours avant la fin de l'essai ou de la période (F9.4). */
export function messageEcheance(p: { essai: boolean; echeance: Date | string; fuseau: string; prix: string; lien: string }): string {
  const date = formatInTimeZone(p.echeance, p.fuseau, "dd/MM", { locale: fr });
  return versGsm7(
    `Brendly : votre ${p.essai ? "essai gratuit" : "abonnement"} se termine le ${date}. Renouvelez (${p.prix}/mois) : ${p.lien}`,
  );
}

/** Objets des emails (le corps reprend le texte du SMS, sans la contrainte GSM-7). */
const OBJETS: Record<CleMessage, (c: ContexteMessage) => string> = {
  demande: (c) => `Demande reçue - ${c.salon}`,
  confirmation: (c) => `Rendez-vous confirmé - ${c.salon}`,
  rappel: (c) => `Rappel de votre rendez-vous - ${c.salon}`,
  annulation_client: (c) => `Rendez-vous annulé - ${c.salon}`,
  deplacement_client: (c) => `Rendez-vous déplacé - ${c.salon}`,
  avis: (c) => `Votre avis sur ${c.salon}`,
  nouvelle_reservation_salon: (c) => `Nouvelle réservation - ${c.salon}`,
  annulation_salon: (c) => `Rendez-vous annulé par le client - ${c.salon}`,
  deplacement_salon: (c) => `Rendez-vous déplacé par le client - ${c.salon}`,
};

export function composerEmail(cle: CleMessage, c: ContexteMessage): { objet: string; texte: string } {
  return { objet: OBJETS[cle](c).slice(0, 200), texte: MESSAGES[cle](c) };
}

export function composerMessage(cle: CleMessage, c: ContexteMessage): string {
  return versGsm7(MESSAGES[cle](c));
}
