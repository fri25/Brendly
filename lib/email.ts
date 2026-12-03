import "server-only";

/**
 * Envoi d'emails par Gmail (F7.4).
 * Actif seulement si GMAIL_USER et GMAIL_APP_PASSWORD sont remplis.
 * GMAIL_APP_PASSWORD est un « mot de passe d'application » Google,
 * pas le mot de passe du compte.
 */
import nodemailer, { type Transporter } from "nodemailer";
import type { ResultatEnvoi } from "@/lib/sms";

export type Email = { destinataire: string; objet: string; texte: string };

export interface FournisseurEmail {
  nom: string;
  envoyer(email: Email): Promise<ResultatEnvoi>;
}

let transport: Transporter | undefined;

/** null : email non configuré, rien n'est envoyé. */
export function fournisseurEmail(): FournisseurEmail | null {
  const utilisateur = process.env.GMAIL_USER?.trim();
  // Google affiche le mot de passe d'application avec des espaces.
  const motDePasse = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
  if (!utilisateur || !motDePasse) return null;

  transport ??= nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: utilisateur, pass: motDePasse },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  const envoi = transport;

  return {
    nom: "gmail",
    async envoyer({ destinataire, objet, texte }) {
      const info = await envoi.sendMail({
        from: { name: "Brendly", address: utilisateur },
        // Adresse sous forme d'objet : impossible d'ajouter d'autres destinataires.
        to: { name: "", address: destinataire },
        subject: objet,
        text: texte,
      });
      return { ok: true, id: String(info.messageId) };
    },
  };
}
