"use client";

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
export function Galerie({ slug, devise, modeles }: { slug: string; devise: string; modeles: ModeleGalerie[] }) {
  const categories = [...new Set(modeles.map((m) => m.categorie).filter((c): c is string => Boolean(c)))];
  const [filtre, setFiltre] = useState<string | null>(null);
  const visibles = filtre ? modeles.filter((m) => m.categorie === filtre) : modeles;

  return (
    <div className="flex flex-col gap-3">
      {categories.length > 1 && (
        <div className="-mx-4 overflow-x-auto px-4">
          <div className="flex gap-2 whitespace-nowrap">
            {[null, ...categories].map((c) => (
              <button
                key={c ?? "tout"}
                type="button"
                aria-pressed={filtre === c}
                onClick={() => setFiltre(c)}
                className={`h-10 rounded-full px-4 text-sm font-medium transition ${
                  filtre === c ? "bg-marque text-white" : "border border-bordure bg-surface hover:border-marque"
                }`}
              >
                {c ?? t.vitrine.tout}
              </button>
            ))}
          </div>
        </div>
      )}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {visibles.map((m) => (
          <li key={m.id} className="flex flex-col overflow-hidden rounded-2xl border border-bordure bg-surface">
            {m.photo ? (
              // Photos compressées à l'envoi ; chargement différé pour les connexions mobiles.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={urlPhoto(m.photo) ?? ""} alt={m.titre} loading="lazy" className="aspect-square w-full object-cover" />
            ) : (
              <div className="aspect-square w-full bg-marque/10" aria-hidden />
            )}
            <div className="flex flex-1 flex-col gap-2 p-3">
              <span className="font-medium leading-tight">{m.titre}</span>
              <span className="text-sm text-attenue">
                {[formaterPrix(m.prix, devise), formaterDuree(m.duree)].filter(Boolean).join(" · ")}
              </span>
              {m.reservable && (
                <Link
                  href={`/${slug}/reserver?modele=${m.id}`}
                  className="mt-auto inline-flex h-10 items-center justify-center rounded-xl bg-marque px-3 text-sm font-semibold text-white hover:bg-marque-fonce"
                >
                  {t.vitrine.reserverCeStyle}
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
