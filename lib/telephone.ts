/**
 * Numéros de téléphone au format international (E.164, ex. « +2290123456789 »).
 * Un numéro saisi sans indicatif reçoit celui du Bénin (+229) par défaut.
 */
export const INDICATIF_DEFAUT = "229";

export function normaliserTelephone(saisie: string, indicatif = INDICATIF_DEFAUT): string | null {
  const brut = saisie.trim();
  if (!/^\+?[0-9 .()-]+$/.test(brut)) return null;

  let chiffres = brut.replace(/\D/g, "");
  if (brut.startsWith("+")) {
    // déjà international
  } else if (chiffres.startsWith("00")) {
    chiffres = chiffres.slice(2);
  } else {
    chiffres = indicatif + chiffres;
  }

  if (chiffres.length < 8 || chiffres.length > 15) return null;
  return `+${chiffres}`;
}

/** Affichage lisible : « +2290197000000 » → « +229 01 97 00 00 00 ». */
export function formaterTelephone(numero: string | null | undefined): string {
  if (!numero) return "";
  const n = normaliserTelephone(numero);
  if (!n) return numero;
  if (n.startsWith("+229")) {
    const local = n.slice(4);
    return `+229 ${local.match(/.{1,2}/g)?.join(" ") ?? local}`;
  }
  return n;
}

/** Lien WhatsApp (wa.me attend le numéro international sans « + »). */
export function lienWhatsApp(numero: string, message?: string): string {
  const base = `https://wa.me/${numero.replace(/\D/g, "")}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
