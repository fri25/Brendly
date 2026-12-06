"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { formaterDuree, formaterPrix } from "@/lib/format";
import { urlPhoto } from "@/lib/photos";
import { t } from "@/lib/textes";

export type ModeleGalerie = {
  id: string;
  titre: string;
  photo: string | null;
  prix: number | null;
  duree: number | null;
  categorie: string | null;
  reservable: boolean;
};

/** Galerie des modèles filtrable par catégorie (F4.2) avec « Réserver ce style » (F4.3). */
export function Galerie({
  slug,
  devise,
  modeles,
  ordreCategories,
}: {
  slug: string;
  devise: string;
  modeles: ModeleGalerie[];
  /** Ordre des catégories choisi par le salon (le même que pour les prestations). */
  ordreCategories: string[];
}) {
  const presentes = new Set(modeles.map((m) => m.categorie).filter((c): c is string => Boolean(c)));
  const categories = [
    ...ordreCategories.filter((c) => presentes.has(c)),
    ...[...presentes].filter((c) => !ordreCategories.includes(c)).sort((a, b) => a.localeCompare(b, "fr")),
  ];
  const [filtre, setFiltre] = useState<string | null>(null);
  const visibles = filtre ? modeles.filter((m) => m.categorie === filtre) : modeles;

  return (
    <div className="flex flex-col gap-5">
      {categories.length > 1 && (
        <div className="-mx-5 overflow-x-auto px-5">
          <div className="flex gap-6 whitespace-nowrap border-b border-bordure">
            {[null, ...categories].map((c) => (
              <button
                key={c ?? "tout"}
                type="button"
                aria-pressed={filtre === c}
                onClick={() => setFiltre(c)}
                className={`-mb-px border-b-2 pb-2.5 text-sm font-medium transition ${
                  filtre === c ? "border-marque text-texte" : "border-transparent text-attenue hover:text-texte"
                }`}
              >
                {c ?? t.vitrine.tout}
              </button>
            ))}
          </div>
        </div>
      )}

      <ul className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3">
        {visibles.map((m) => {
          const url = urlPhoto(m.photo);
          const infos = [formaterPrix(m.prix, devise), formaterDuree(m.duree)].filter(Boolean).join(" · ");
          const contenu = (
            <>
              <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-sable">
                {url ? (
                  // Redimensionnée à la taille de la vignette ; chargement différé pour les connexions mobiles.
                  <Image
                    src={url}
                    alt={m.titre}
                    fill
                    sizes="(min-width: 40rem) 15rem, 50vw"
                    className="object-cover transition duration-500 group-hover:scale-105"
                  />
                ) : (
                  // Sans photo : carte typographique plutôt qu'un bloc vide.
                  <div className="flex size-full flex-col items-center justify-center gap-3 p-4 text-center">
                    <span className="h-px w-8 bg-marque" aria-hidden />
                    <span className="font-display text-lg leading-snug text-texte/80 italic">{m.titre}</span>
                    <span className="h-px w-8 bg-marque" aria-hidden />
                  </div>
                )}
              </div>
              <div className="mt-2.5 flex flex-col gap-0.5">
                <span className="font-display text-base leading-snug">{m.titre}</span>
                {infos && <span className="text-sm text-attenue">{infos}</span>}
                {m.reservable && (
                  <span className="mt-1 text-sm font-semibold text-accent">
                    {t.vitrine.reserverCeStyle} <span aria-hidden>→</span>
                  </span>
                )}
              </div>
            </>
          );
          return (
            <li key={m.id}>
              {m.reservable ? (
                <Link href={`/${slug}/reserver?modele=${m.id}`} className="group block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-marque">
                  {contenu}
                </Link>
              ) : (
                <div className="group">{contenu}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
