"use client";

import { useState, type ComponentProps } from "react";
import { AideEtErreur, decritPar, styleChamp } from "@/components/ui";

/** Champ mot de passe avec un bouton « Afficher » : évite les fautes de frappe sur téléphone. */
export function ChampMotDePasse({
  label,
  name,
  erreur,
  aide,
  id,
  ...props
}: Omit<ComponentProps<"input">, "type"> & { label: string; name: string; erreur?: string; aide?: string }) {
  const [visible, setVisible] = useState(false);
  const idChamp = id ?? name;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={idChamp} className="text-sm font-medium text-texte">
        {label}
      </label>
      <div className="relative">
        <input
          id={idChamp}
          name={name}
          type={visible ? "text" : "password"}
          aria-invalid={erreur ? true : undefined}
          aria-describedby={decritPar(name, aide, erreur)}
          className={`h-12 pr-24 ${styleChamp}`}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-controls={idChamp}
          className="absolute inset-y-0 right-0 flex min-w-11 items-center rounded-r-xl px-4 text-sm font-semibold text-accent hover:underline"
        >
          {visible ? "Masquer" : "Afficher"}
          <span className="sr-only"> le mot de passe</span>
        </button>
      </div>
      <AideEtErreur name={name} aide={aide} erreur={erreur} />
    </div>
  );
}
