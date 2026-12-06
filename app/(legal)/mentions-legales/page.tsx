import type { Metadata } from "next";
import Link from "next/link";
import { EDITEUR } from "@/lib/legal";

export const metadata: Metadata = { title: "Mentions légales" };

export default function MentionsLegales() {
  return (
    <>
      <h1>Mentions légales</h1>
      <p className="text-sm text-attenue">Dernière mise à jour : {EDITEUR.miseAJour}</p>

      <h2>Éditeur du site</h2>
      <ul>
        <li>{EDITEUR.nom} : {EDITEUR.forme}</li>
        <li>RCCM : {EDITEUR.rccm}</li>
        <li>IFU : {EDITEUR.ifu}</li>
        <li>Siège : {EDITEUR.adresse}</li>
        <li>Email : {EDITEUR.email}</li>
        <li>Téléphone : {EDITEUR.telephone}</li>
        <li>Directeur de la publication : {EDITEUR.directeurPublication}</li>
      </ul>

      <h2>Hébergement</h2>
      <p>{EDITEUR.hebergeur}</p>

      <h2>Contenus publiés par les salons</h2>
      <p>
        Chaque salon est seul responsable des informations, prix, photos et textes publiés sur sa page. Pour signaler un
        contenu illicite, écrivez à {EDITEUR.email} en indiquant l&apos;adresse de la page concernée.
      </p>

      <h2>Données personnelles</h2>
      <p>
        Le traitement des données personnelles est décrit dans la <Link href="/confidentialite">politique de confidentialité</Link>.
      </p>
    </>
  );
}
