/**
 * Numéros Mobile Money sur lesquels les salons paient leur abonnement.
 *
 * Ordre de priorité :
 *   1. les comptes saisis par le super-admin (Admin → Paramètres), en base ;
 *   2. sinon cette configuration : variables d'environnement PAIEMENT_*, à défaut
 *      les valeurs ci-dessous.
 * Un opérateur sans numéro n'est pas affiché. Si aucun numéro n'est disponible,
 * la page Abonnement garde son message « numéros pas encore disponibles ».
 *
 * Variables (facultatives, Vercel → Settings → Environment Variables) :
 *   PAIEMENT_TITULAIRE, PAIEMENT_MTN_NUMERO, PAIEMENT_MTN_USSD,
 *   PAIEMENT_MOOV_NUMERO, PAIEMENT_MOOV_USSD, PAIEMENT_CELTIIS_NUMERO, PAIEMENT_CELTIIS_USSD
 */
import { normaliserTelephone } from "@/lib/telephone";
import type { ComptePaiement, MoyenMobileMoney } from "@/lib/validation";

const DEFAUTS = {
  titulaire: "YEMADJE ELFRIDA MELVINE FLEUR SEDJRO",
  mtn_momo: { numero: "0157866959", ussd: "*880#" },
  moov_money: { numero: "+229 0198353885", ussd: "*855#" },
  // TODO : numéro Celtiis Cash non communiqué. À renseigner ici ou dans PAIEMENT_CELTIIS_NUMERO.
  celtiis_cash: { numero: "", ussd: "" },
} as const;

const PREFIXES: Record<MoyenMobileMoney, string> = { mtn_momo: "MTN", moov_money: "MOOV", celtiis_cash: "CELTIIS" };

type Env = Record<string, string | undefined>;

/** Comptes issus de la configuration (variables d'environnement, sinon valeurs par défaut). */
export function comptesConfigures(env: Env = process.env): ComptePaiement[] {
  const titulaire = env.PAIEMENT_TITULAIRE?.trim() || DEFAUTS.titulaire;
  const comptes: ComptePaiement[] = [];
  for (const moyen of Object.keys(PREFIXES) as MoyenMobileMoney[]) {
    const p = PREFIXES[moyen];
    const numero = normaliserTelephone((env[`PAIEMENT_${p}_NUMERO`] ?? DEFAUTS[moyen].numero).trim());
    if (!numero) continue;
    const ussd = (env[`PAIEMENT_${p}_USSD`] ?? DEFAUTS[moyen].ussd).trim();
    comptes.push({ moyen, numero, beneficiaire: titulaire, ussd: /^[0-9*#]+$/.test(ussd) ? ussd : null });
  }
  return comptes;
}

/** Comptes à afficher : ceux de l'admin s'il en a saisi, sinon la configuration. */
export function comptesPaiementAffiches(comptesAdmin: ComptePaiement[], env: Env = process.env): ComptePaiement[] {
  return comptesAdmin.length > 0 ? comptesAdmin : comptesConfigures(env);
}
