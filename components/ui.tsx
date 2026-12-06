import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

/** Bordure des champs : --bordure-champ (≥ 3:1 sur le fond, WCAG 1.4.11), plus marquée que les séparateurs. */
export const styleChamp =
  "w-full rounded-xl border border-bordure-champ bg-surface px-4 text-base text-texte outline-none transition focus:border-marque focus:ring-2 focus:ring-marque/25 aria-invalid:border-erreur";

export function AideEtErreur({ name, aide, erreur }: { name: string; aide?: string; erreur?: string }) {
  return (
    <>
      {aide && !erreur && (
        <p id={`${name}-aide`} className="text-sm text-attenue">
          {aide}
        </p>
      )}
      {erreur && (
        <p id={`${name}-erreur`} className="text-sm text-erreur">
          {erreur}
        </p>
      )}
    </>
  );
}

export function decritPar(name: string, aide?: string, erreur?: string) {
  if (erreur) return `${name}-erreur`;
  if (aide) return `${name}-aide`;
  return undefined;
}

type ProprietesChamp = { label: string; name: string; erreur?: string; aide?: string };

/** Champ de formulaire accessible : libellé, aide et erreur reliés à l'input. */
export function Champ({ label, name, erreur, aide, id, ...props }: ComponentProps<"input"> & ProprietesChamp) {
  const idChamp = id ?? name;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={idChamp} className="text-sm font-medium text-texte">
        {label}
      </label>
      <input
        id={idChamp}
        name={name}
        aria-invalid={erreur ? true : undefined}
        aria-describedby={decritPar(name, aide, erreur)}
        className={`h-12 ${styleChamp}`}
        {...props}
      />
      <AideEtErreur name={name} aide={aide} erreur={erreur} />
    </div>
  );
}

export function ZoneTexte({ label, name, erreur, aide, ...props }: ComponentProps<"textarea"> & ProprietesChamp) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-sm font-medium text-texte">
        {label}
      </label>
      <textarea
        id={name}
        name={name}
        rows={3}
        aria-invalid={erreur ? true : undefined}
        aria-describedby={decritPar(name, aide, erreur)}
        className={`py-3 ${styleChamp}`}
        {...props}
      />
      <AideEtErreur name={name} aide={aide} erreur={erreur} />
    </div>
  );
}

export function Selecteur({
  label,
  name,
  erreur,
  aide,
  children,
  ...props
}: ComponentProps<"select"> & ProprietesChamp) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-sm font-medium text-texte">
        {label}
      </label>
      <select
        id={name}
        name={name}
        aria-invalid={erreur ? true : undefined}
        aria-describedby={decritPar(name, aide, erreur)}
        className={`h-12 ${styleChamp}`}
        {...props}
      >
        {children}
      </select>
      <AideEtErreur name={name} aide={aide} erreur={erreur} />
    </div>
  );
}

export function CaseACocher({
  label,
  erreur,
  ...props
}: Omit<ComponentProps<"input">, "type"> & { label: ReactNode; erreur?: string }) {
  const idErreur = erreur && props.name ? `${props.name}-erreur` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label
        className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border bg-surface px-4 py-2 ${erreur ? "border-erreur" : "border-bordure"}`}
      >
        <input
          type="checkbox"
          className="size-5 shrink-0 accent-marque"
          aria-invalid={erreur ? true : undefined}
          aria-describedby={idErreur}
          {...props}
        />
        <span className="text-base">{label}</span>
      </label>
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
}: ComponentProps<"button"> & { variante?: "plein" | "contour" | "danger" }) {
  const styles = {
    plein: "bg-marque text-white hover:bg-marque-fonce",
    contour: "border border-bordure bg-surface text-texte hover:bg-fond",
    danger: "border border-erreur/40 bg-surface text-erreur hover:bg-erreur/10",
  }[variante];
  return (
    <button
      className={`inline-flex h-12 w-full items-center justify-center rounded-xl px-5 text-base font-semibold transition disabled:opacity-60 ${styles} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function LienBouton({ href, children, className = "" }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={`inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-marque px-4 text-sm font-semibold text-white hover:bg-marque-fonce ${className}`}
    >
      {children}
    </Link>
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

/** Une marge interne passée en className (p-0, sm:p-4…) remplace celle par défaut au lieu d'entrer en conflit avec elle. */
const MARGE_PERSONNALISEE = /(^|\s)(sm:)?p-\d/;

export function Carte({ children, className = "" }: { children: ReactNode; className?: string }) {
  const marge = MARGE_PERSONNALISEE.test(className) ? "" : "p-5 sm:p-8";
  return (
    <div className={`rounded-2xl border border-bordure bg-surface shadow-sm ${marge} ${className}`}>
      {children}
    </div>
  );
}

export function Badge({ children, ton = "neutre" }: { children: ReactNode; ton?: "neutre" | "marque" }) {
  const styles = ton === "marque" ? "bg-marque/10 text-accent" : "bg-bordure/60 text-attenue";
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${styles}`}>{children}</span>;
}

export function EnTetePage({ titre, action }: { titre: string; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h1 className="text-2xl font-bold">{titre}</h1>
      {action}
    </div>
  );
}

export function LienRetour({ href }: { href: string }) {
  return (
    <Link href={href} className="self-start text-sm font-medium text-attenue hover:text-texte">
      ← Retour
    </Link>
  );
}

export function Vide({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <Carte className="flex flex-col items-center gap-4 text-center">
      <p className="text-attenue">{children}</p>
      {action}
    </Carte>
  );
}

export function Squelette({ className = "h-32" }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-bordure/50 ${className}`} />;
}
