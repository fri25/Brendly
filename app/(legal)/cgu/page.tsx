import type { Metadata } from "next";
import Link from "next/link";
import { EDITEUR } from "@/lib/legal";

export const metadata: Metadata = { title: "Conditions générales d'utilisation" };

export default function Cgu() {
  return (
    <>
      <h1>Conditions générales d&apos;utilisation</h1>
      <p className="text-sm text-attenue">Dernière mise à jour : {EDITEUR.miseAJour}</p>
      <p>
        {EDITEUR.nom} est un service de réservation en ligne pour les salons de coiffure et de beauté. Ces conditions
        s&apos;appliquent aux salons qui créent un compte et aux clients qui réservent un rendez-vous. Utiliser le service
        vaut acceptation de ces conditions.
      </p>

      <h2>1. Pour les salons</h2>
      <h3 className="font-semibold">Compte</h3>
      <p>
        Vous vous engagez à fournir des informations exactes et à garder votre mot de passe confidentiel. Vous êtes
        responsable des accès que vous donnez à vos coiffeurs.
      </p>
      <h3 className="font-semibold">Abonnement</h3>
      <ul>
        <li>Le premier mois est gratuit, sans engagement ni moyen de paiement à fournir.</li>
        <li>
          Ensuite, l&apos;abonnement est payable chaque mois par Mobile Money, au tarif affiché sur la page d&apos;accueil et
          dans votre espace « Abonnement ». Toute évolution du tarif est annoncée au moins 30 jours à l&apos;avance.
        </li>
        <li>
          Sans paiement après l&apos;échéance et le délai de grâce, le salon est suspendu : la page publique est désactivée
          et l&apos;espace passe en lecture seule. Aucune donnée n&apos;est supprimée ; tout se réactive dès la validation du
          paiement.
        </li>
        <li>Un mois commencé est dû et n&apos;est pas remboursé.</li>
      </ul>
      <h3 className="font-semibold">Contenus et clients</h3>
      <p>
        Vous êtes responsable des prix, photos, textes et horaires publiés, et de la relation avec vos clients
        (prestations, retards, annulations). Vous ne publiez que des photos dont vous avez les droits. Vous utilisez les
        données de vos clients uniquement pour gérer leurs rendez-vous, conformément à la{" "}
        <Link href="/confidentialite">politique de confidentialité</Link>, et effacez leurs données s&apos;ils le demandent.
      </p>

      <h2>2. Pour les clients</h2>
      <ul>
        <li>
          La réservation est un engagement auprès du salon. Un nouveau client peut devoir attendre la confirmation du
          salon.
        </li>
        <li>
          Vous pouvez annuler ou déplacer en ligne jusqu&apos;au délai fixé par le salon, indiqué avant de confirmer. Passé ce
          délai, contactez directement le salon.
        </li>
        <li>Les prix et la prestation relèvent du salon ; le paiement se fait au salon.</li>
        <li>Les avis doivent être sincères et respectueux ; un avis abusif peut être masqué.</li>
      </ul>

      <h2>3. Rôle de {EDITEUR.nom}</h2>
      <p>
        {EDITEUR.nom} fournit l&apos;outil de réservation et ne réalise pas les prestations. Nous faisons notre possible pour
        que le service soit disponible et que les messages partent, sans pouvoir le garantir en permanence (coupure de
        réseau, opérateur SMS). {EDITEUR.nom} n&apos;est pas responsable d&apos;un litige entre un salon et son client.
      </p>
      <p>
        Nous pouvons suspendre un compte en cas de fraude, de contenu illicite ou d&apos;usage abusif, après avoir prévenu le
        salon sauf urgence.
      </p>

      <h2>4. Résiliation</h2>
      <p>
        Un salon peut arrêter à tout moment en ne renouvelant pas son abonnement, ou demander la suppression de son compte
        à {EDITEUR.email}.
      </p>

      <h2>5. Droit applicable</h2>
      <p>
        Ces conditions sont soumises au droit béninois. En cas de désaccord, une solution amiable est recherchée en priorité
        ; à défaut, les tribunaux de Cotonou sont compétents.
      </p>

      <h2>Contact</h2>
      <p>
        <a href={`mailto:${EDITEUR.email}`}>{EDITEUR.email}</a>
        {EDITEUR.telephone && <> · {EDITEUR.telephone}</>}
      </p>
    </>
  );
}
