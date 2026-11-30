import type { ComponentProps, ReactNode } from "react";

/** Champ de formulaire accessible : libellé, aide et erreur reliés à l'input. */
export function Champ({
  label,
  name,
  erreur,
  aide,
  ...props
}: ComponentProps<"input"> & { label: string; name: string; erreur?: string; aide?: string }) {
  const idAide = aide ? `${name}-aide` : undefined;
  const idErreur = erreur ? `${name}-erreur` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-sm font-medium text-texte">
        {label}
      </label>
      <input
        id={name}
        name={name}
        aria-invalid={erreur ? true : undefined}
        aria-describedby={[idAide, idErreur].filter(Boolean).join(" ") || undefined}
        className="h-12 w-full rounded-xl border border-bordure bg-surface px-4 text-base text-texte outline-none transition focus:border-marque focus:ring-2 focus:ring-marque/25 aria-invalid:border-erreur"
        {...props}
      />
      {aide && !erreur && (
        <p id={idAide} className="text-sm text-attenue">
          {aide}
        </p>
      )}
      {erreur && (
        <p id={idErreur} className="text-sm text-erreur">
          {erreur}
        </p>
      )}
    </div>
  );
}

export function Bouton({
  children,
  variante = "plein",
  className = "",
  ...props
}: ComponentProps<"button"> & { variante?: "plein" | "contour" }) {
  const styles =
    variante === "plein"
      ? "bg-marque text-white hover:bg-marque-fonce"
      : "border border-bordure bg-surface text-texte hover:bg-fond";
  return (
    <button
      className={`inline-flex h-12 w-full items-center justify-center rounded-xl px-5 text-base font-semibold transition disabled:opacity-60 ${styles} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Alerte({ type, children }: { type: "erreur" | "succes"; children: ReactNode }) {
  const styles =
    type === "erreur"
      ? "border-erreur/30 bg-erreur/10 text-erreur"
      : "border-succes/30 bg-succes/10 text-succes";
  return (
    <div role={type === "erreur" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${styles}`}>
      {children}
    </div>
  );
}

export function Carte({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-bordure bg-surface p-5 shadow-sm sm:p-8 ${className}`}>
      {children}
    </div>
  );
}
