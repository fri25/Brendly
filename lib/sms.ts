import "server-only";

/**
 * Abstraction d'envoi de SMS (IMPLEMENTATION.md §2 : `sendSms()`).
 *
 * Fournisseur choisi par la variable SMS_FOURNISSEUR :
 *   - « journal » (défaut) : n'envoie RIEN. Le message est seulement écrit dans
 *     le journal des notifications (visible dans le dashboard) et en console.
 *   - un vrai fournisseur sera ajouté ici une fois choisi (point 12.2 du cahier),
 *     avec SMS_API_KEY et SMS_SENDER_ID.
 */

export type ResultatEnvoi = { ok: true; id: string } | { ok: false; erreur: string };

export interface FournisseurSms {
  nom: string;
  envoyer(numero: string, texte: string): Promise<ResultatEnvoi>;
}

/** +2290123456789 → +22901****89 (pas de numéro complet dans les logs). */
export function masquerNumero(numero: string): string {
  return numero.length > 8 ? `${numero.slice(0, 6)}${"*".repeat(numero.length - 8)}${numero.slice(-2)}` : "***";
}

const journal: FournisseurSms = {
  nom: "journal",
  async envoyer(numero, texte) {
    console.info(`[SMS journal] → ${masquerNumero(numero)} : ${texte}`);
    return { ok: true, id: `journal-${crypto.randomUUID()}` };
  },
};

export function fournisseurSms(): FournisseurSms {
  const nom = process.env.SMS_FOURNISSEUR || "journal";
  switch (nom) {
    case "journal":
      return journal;
    default:
      throw new Error(`Fournisseur SMS inconnu : ${nom}`);
  }
}

export function sendSms(numero: string, texte: string, fournisseur: FournisseurSms = fournisseurSms()) {
  return fournisseur.envoyer(numero, texte);
}
