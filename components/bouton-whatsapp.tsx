"use client";

import { startTransition } from "react";
import { IconeWhatsApp } from "@/components/icones";

/**
 * Ouvre WhatsApp avec le message prêt (wa.me : l'application sur mobile, WhatsApp Web
 * sinon) et note l'ouverture dans le journal. Le lien s'ouvre dans un nouvel onglet :
 * la page reste là, l'enregistrement va jusqu'au bout.
 */
export function BoutonWhatsApp({
  href,
  noter,
  libelle,
  variante = "contour",
  className = "",
}: {
  href: string;
  noter: () => Promise<void>;
  libelle: string;
  variante?: "plein" | "contour" | "icone";
  className?: string;
}) {
  const styles = {
    plein: "h-12 w-full rounded-xl bg-[#1fa855] px-5 text-base text-white hover:bg-[#178a45]",
    contour: "h-10 rounded-xl border border-bordure bg-surface px-3 text-sm hover:border-[#1fa855]",
    icone: "size-11 shrink-0 rounded-xl border border-bordure bg-surface hover:border-[#1fa855]",
  }[variante];

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={variante === "icone" ? libelle : undefined}
      title={variante === "icone" ? libelle : undefined}
      onClick={() => startTransition(() => noter())}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition ${styles} ${className}`}
    >
      <IconeWhatsApp className={variante === "plein" ? "size-5" : "size-5 text-[#1fa855]"} />
      {variante !== "icone" && <span>{libelle}</span>}
    </a>
  );
}
