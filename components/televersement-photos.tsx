"use client";

import { useState, type ChangeEvent } from "react";
import { compresserImage } from "@/lib/compression-image";
import { BUCKET_PHOTOS, nouveauCheminPhoto, urlPhoto, type DossierPhoto } from "@/lib/photos";
import { creerClientNavigateur } from "@/lib/supabase/client";
import { t } from "@/lib/textes";

/**
 * Envoi de photos vers Supabase Storage depuis le navigateur (clé anon + session :
 * la policy de stockage n'autorise que le dossier du salon de l'utilisateur).
 * Les chemins obtenus sont transmis au formulaire dans le champ caché `name` :
 *   - max = 1 : le chemin seul (ou vide)
 *   - max > 1 : un tableau JSON
 * Les fichiers retirés sont supprimés du stockage par la Server Action à l'enregistrement.
 */
export function TeleversementPhotos({
  salonId,
  dossier,
  name,
  label,
  initiales,
  max,
  erreur: erreurServeur,
}: {
  salonId: string;
  dossier: DossierPhoto;
  name: string;
  label: string;
  initiales: string[];
  max: number;
  erreur?: string;
}) {
  const [chemins, setChemins] = useState<string[]>(initiales);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function choisir(e: ChangeEvent<HTMLInputElement>) {
    const place = max === 1 ? 1 : max - chemins.length;
    const fichiers = Array.from(e.target.files ?? []).slice(0, place);
    e.target.value = "";
    if (fichiers.length === 0) return;

    setEnvoi(true);
    setErreur(null);
    const supabase = creerClientNavigateur();
    try {
      for (const fichier of fichiers) {
        const { blob, extension } = await compresserImage(fichier);
        const chemin = nouveauCheminPhoto(salonId, dossier, extension);
        const { error } = await supabase.storage.from(BUCKET_PHOTOS).upload(chemin, blob, {
          contentType: blob.type,
          cacheControl: "31536000",
          upsert: false,
        });
        if (error) throw error;
        setChemins((cs) => (max === 1 ? [chemin] : [...cs, chemin]));
      }
    } catch (err) {
      console.error(err);
      setErreur(t.photos.erreurEnvoi);
    } finally {
      setEnvoi(false);
    }
  }

  const valeur = max === 1 ? (chemins[0] ?? "") : JSON.stringify(chemins);
  const peutAjouter = max === 1 || chemins.length < max;
  const idInput = `${name}-fichier`;

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      <input type="hidden" name={name} value={valeur} />

      {chemins.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {chemins.map((chemin) => (
            <li key={chemin} className="relative">
              {/* Photos déjà compressées à l'envoi : <img> suffit, sans optimisation serveur. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={urlPhoto(chemin) ?? ""}
                alt=""
                loading="lazy"
                className="aspect-square w-full rounded-xl border border-bordure object-cover"
              />
              <button
                type="button"
                onClick={() => setChemins((cs) => cs.filter((c) => c !== chemin))}
                className="absolute right-1 top-1 rounded-lg bg-surface/90 px-2 py-1 text-xs font-semibold text-erreur shadow"
              >
                {t.photos.retirer}
              </button>
            </li>
          ))}
        </ul>
      )}

      {peutAjouter && (
        <label
          htmlFor={idInput}
          className={`inline-flex h-12 cursor-pointer items-center justify-center rounded-xl border border-dashed border-bordure bg-surface px-4 text-sm font-semibold text-accent hover:bg-fond ${envoi ? "pointer-events-none opacity-60" : ""}`}
        >
          {envoi ? t.photos.envoi : max === 1 && chemins.length ? t.photos.changer : `+ ${t.photos.ajouter}`}
          <input
            id={idInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple={max > 1}
            onChange={choisir}
            disabled={envoi}
            className="sr-only"
          />
        </label>
      )}
      <p className="text-sm text-attenue">{t.photos.formatsAcceptes}</p>
      {(erreur || erreurServeur) && <p className="text-sm text-erreur">{erreur ?? erreurServeur}</p>}
    </div>
  );
}
