import type { Metadata } from "next";
import { EDITEUR } from "@/lib/legal";

export const metadata: Metadata = { title: "Politique de confidentialité" };

export default function Confidentialite() {
  return (
    <>
      <h1>Politique de confidentialité</h1>
      <p className="text-sm text-attenue">Dernière mise à jour : {EDITEUR.miseAJour}</p>
      <p>
        Cette politique explique quelles données {EDITEUR.nom} collecte, pourquoi, combien de temps elles sont gardées et
        comment exercer vos droits. Elle s&apos;applique dans le cadre de la loi n° 2017-20 du 20 avril 2018 portant Code du
        numérique en République du Bénin (livre V, protection des données à caractère personnel).
      </p>

      <h2>Qui est responsable de vos données ?</h2>
      <ul>
        <li>
          <strong>Vous êtes client d&apos;un salon</strong> : le salon chez qui vous réservez est responsable du traitement.{" "}
          {EDITEUR.nom} agit pour son compte, comme sous-traitant, et n&apos;utilise pas vos données à d&apos;autres fins.
        </li>
        <li>
          <strong>Vous êtes un salon ou un coiffeur utilisateur de {EDITEUR.nom}</strong> : {EDITEUR.nom} est responsable
          du traitement des données de votre compte.
        </li>
      </ul>

      <h2>Données collectées</h2>
      <ul>
        <li>
          Clients : nom, numéro de téléphone, email (facultatif), rendez-vous pris, avis déposés, et votre accord pour
          recevoir des SMS.
        </li>
        <li>Salons et coiffeurs : nom, email, mot de passe (chiffré), informations du salon, paiements d&apos;abonnement.</li>
        <li>
          Données techniques : une empreinte non réversible de l&apos;adresse IP, utilisée seulement pour limiter les abus
          (réservations en masse, tentatives répétées).
        </li>
      </ul>

      <h2>Pourquoi ?</h2>
      <ul>
        <li>Enregistrer et gérer votre rendez-vous (exécution du service demandé).</li>
        <li>
          Vous envoyer la confirmation, le rappel et la demande d&apos;avis par email (si vous l&apos;avez donné), par
          SMS (si vous l&apos;avez accepté, quand ce service sera disponible), ou par WhatsApp : dans ce cas, c&apos;est le
          salon qui vous écrit depuis son propre téléphone, à partir d&apos;un message préparé par {EDITEUR.nom}.
        </li>
        <li>Permettre au salon de vous reconnaître lors de vos prochaines réservations.</li>
        <li>Gérer les comptes et l&apos;abonnement des salons.</li>
      </ul>
      <p>
        Aucune donnée n&apos;est vendue ni utilisée pour de la publicité. {EDITEUR.nom} ne dépose pas de cookie publicitaire
        ni de mesure d&apos;audience : seuls des cookies de connexion sont utilisés pour les comptes des salons.
      </p>

      <h2>Qui y a accès ?</h2>
      <ul>
        <li>Le salon concerné et, pour leur propre planning, ses coiffeurs.</li>
        <li>
          Les prestataires techniques de {EDITEUR.nom}, liés par contrat : hébergement de la base de données et des photos,
          envoi des emails et des SMS. Certains peuvent être situés hors du Bénin ; ces transferts sont encadrés
          conformément au Code du numérique.
        </li>
      </ul>

      <h2>Combien de temps ?</h2>
      <p>
        Les données d&apos;un client sont conservées tant qu&apos;il est client du salon, et au plus 3 ans après son dernier
        rendez-vous. Les données d&apos;un compte salon sont conservées pendant la durée de l&apos;abonnement, puis
        supprimées dans un délai d&apos;un an après la fermeture du compte, sauf obligation légale de conservation (pièces
        comptables).
      </p>

      <h2>Vos droits</h2>
      <p>
        Vous pouvez demander l&apos;accès à vos données, leur rectification ou leur suppression, et vous opposer à
        l&apos;envoi de SMS. Clients : adressez-vous d&apos;abord au salon, qui peut effacer vos données depuis son espace ;
        vous pouvez aussi écrire à {EDITEUR.email}. Nous répondons dans un délai d&apos;un mois.
      </p>
      <p>
        Si vous estimez que vos droits ne sont pas respectés, vous pouvez saisir l&apos;Autorité de Protection des Données à
        caractère Personnel (APDP) du Bénin.
      </p>

      <h2>Sécurité</h2>
      <p>
        Les échanges sont chiffrés (HTTPS), les mots de passe ne sont jamais stockés en clair et chaque salon n&apos;accède
        qu&apos;à ses propres données.
      </p>
    </>
  );
}
