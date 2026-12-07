/**
 * Messages WhatsApp envoyés « à la main » par le salon (lien wa.me pré-rempli).
 *
 * Tant qu'aucun fournisseur SMS n'est branché, c'est le seul moyen fiable de
 * prévenir un client qui n'a pas donné d'email : le salon tape sur le bouton,
 * WhatsApp s'ouvre avec le message prêt, il n'a plus qu'à envoyer.
 * Contrairement aux SMS, aucune contrainte GSM-7 : accents et emojis passent.
 */
import { differenceInCalendarDays } from "date-fns";
import { formatInTimeZone, toZonedTime } from "date-fns-tz";
import { fr } from "date-fns/locale";

const INDICATIF_BENIN = "229";

/**
 * Numéro au format attendu par wa.me : international, chiffres seuls.
 *   « 01 57 86 69 59 »     → « 2290157866959 »
 *   « +229 01 57 86 69 59 » / « 00229… » / « 229… » → idem
 *   « 97 00 00 00 » (ancien numéro à 8 chiffres) → « 2290197000000 »
 *   « +33 6 12 34 56 78 »  → « 33612345678 » (numéro étranger conservé)
 * Renvoie null si le numéro est inexploitable.
 */
export function normaliserNumeroWhatsApp(saisie: string | null | undefined): string | null {
  if (!saisie) return null;
  const brut = saisie.trim();
  if (!/^\+?[0-9 .()/-]+$/.test(brut)) return null;
  let chiffres = brut.replace(/\D/g, "");
  const international = brut.startsWith("+") || chiffres.startsWith("00");
  if (chiffres.startsWith("00")) chiffres = chiffres.slice(2);

  let local: string;
  if (chiffres.startsWith(INDICATIF_BENIN) && chiffres.length >= 11) local = chiffres.slice(3);
  else if (international) {
    // Numéro étranger : on le garde tel quel s'il a une longueur plausible (E.164).
    return chiffres.length >= 8 && chiffres.length <= 15 ? chiffres : null;
  } else local = chiffres;

  // Numérotation béninoise à 10 chiffres (depuis 2024) : « 01 » devant les anciens numéros à 8 chiffres.
  if (local.length === 8) local = `01${local}`;
  if (!/^01\d{8}$/.test(local)) return null;
  return `${INDICATIF_BENIN}${local}`;
}

/** Lien wa.me avec message pré-rempli ; null si le numéro est inexploitable. */
export function buildWhatsAppLink(phone: string | null | undefined, message: string): string | null {
  const numero = normaliserNumeroWhatsApp(phone);
  if (!numero) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(message)}`;
}

// -----------------------------------------------------------------------------
// Modèles
// -----------------------------------------------------------------------------

export type TypeWhatsApp = "demande" | "confirmation" | "rappel";

export type ContexteWhatsApp = {
  client: string; // nom complet : seul le prénom (premier mot) est utilisé
  salon: string;
  service: string;
  coiffeur?: string | null;
  debut: string | Date; // instant du rendez-vous
  fuseau: string; // fuseau du salon
  lien: string; // lien de suivi /r/<code>
  adresse?: string | null;
  ville?: string | null;
  maintenant?: Date; // pour « aujourd'hui » / « demain »
};

function prenom(nom: string): string {
  return nom.trim().split(/\s+/)[0] ?? "";
}

function bonjour(c: ContexteWhatsApp): string {
  const p = prenom(c.client);
  return p ? `Bonjour ${p}` : "Bonjour";
}

/** « 10h00 » */
function heure(c: ContexteWhatsApp): string {
  return formatInTimeZone(c.debut, c.fuseau, "HH'h'mm");
}

/** « samedi 12 décembre » */
function jourDate(c: ContexteWhatsApp): string {
  return formatInTimeZone(c.debut, c.fuseau, "EEEE d MMMM", { locale: fr });
}

/** « aujourd'hui », « demain » ou « le samedi 12 décembre », dans le fuseau du salon. */
export function quandRelatif(c: ContexteWhatsApp): string {
  const maintenant = c.maintenant ?? new Date();
  const ecart = differenceInCalendarDays(toZonedTime(c.debut, c.fuseau), toZonedTime(maintenant, c.fuseau));
  if (ecart === 0) return "aujourd'hui";
  if (ecart === 1) return "demain";
  return `le ${jourDate(c)}`;
}

function adresse(c: ContexteWhatsApp): string | null {
  const morceaux = [c.adresse?.trim(), c.ville?.trim()].filter(Boolean);
  return morceaux.length ? morceaux.join(", ") : null;
}

export const MESSAGES_WHATSAPP: Record<TypeWhatsApp, (c: ContexteWhatsApp) => string> = {
  confirmation: (c) =>
    `${bonjour(c)}, votre rendez-vous chez ${c.salon} est confirmé ✅ : ${c.service} le ${jourDate(c)} à ${heure(c)}` +
    `${c.coiffeur ? ` avec ${c.coiffeur}` : ""}. Pour annuler ou déplacer : ${c.lien}. À bientôt !`,
  rappel: (c) => {
    const lieu = adresse(c);
    return (
      `${bonjour(c)}, petit rappel ⏰ : rendez-vous ${quandRelatif(c)} à ${heure(c)} chez ${c.salon} pour ${c.service}.` +
      `${lieu ? ` Adresse : ${lieu}.` : ""} Un empêchement ? ${c.lien}`
    );
  },
  demande: (c) =>
    `${bonjour(c)}, nous avons bien reçu votre demande pour ${c.service} le ${jourDate(c)} à ${heure(c)}. ` +
    `Nous vous confirmons très vite. Suivi : ${c.lien}`,
};

export function messageWhatsApp(type: TypeWhatsApp, c: ContexteWhatsApp): string {
  return MESSAGES_WHATSAPP[type](c);
}

/** Message adapté au statut : demande en attente → accusé de réception, confirmé → rappel. */
export function typeSelonStatut(statut: string): TypeWhatsApp | null {
  if (statut === "en_attente") return "demande";
  if (statut === "confirme") return "rappel";
  return null;
}
