"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { t } from "@/lib/textes";

const ONGLETS = [
  { segment: "salon", libelle: t.nav.salon },
  { segment: "services", libelle: t.nav.services },
  { segment: "equipe", libelle: t.nav.equipe },
  { segment: "modeles", libelle: t.nav.modeles },
  { segment: "horaires", libelle: t.nav.horaires },
  { segment: "agenda", libelle: t.nav.agenda },
  { segment: "reservations", libelle: t.nav.reservations },
  { segment: "clients", libelle: t.nav.clients },
  { segment: "avis", libelle: t.nav.avis },
  { segment: "notifications", libelle: t.nav.notifications },
  { segment: "abonnement", libelle: t.nav.abonnement },
] as const;

/** Un coiffeur relié au salon ne voit que son planning et ses indisponibilités (F1.5). */
const ONGLETS_COIFFEUR = [
  { segment: "agenda", libelle: t.nav.monPlanning },
  { segment: "indisponibilites", libelle: t.nav.mesIndisponibilites },
] as const;

/** Onglets du salon, défilables horizontalement sur mobile. */
export function OngletsSalon({ salonId, role }: { salonId: string; role: "proprietaire" | "coiffeur" }) {
  const chemin = usePathname();
  const onglets = role === "coiffeur" ? ONGLETS_COIFFEUR : ONGLETS;
  return (
    <nav aria-label="Sections du salon" className="-mx-4 overflow-x-auto px-4">
      <ul className="flex gap-1 whitespace-nowrap">
        {onglets.map(({ segment, libelle }) => {
          const href = `/dashboard/${salonId}/${segment}`;
          const actif = chemin === href || chemin.startsWith(`${href}/`);
          return (
            <li key={segment}>
              <Link
                href={href}
                aria-current={actif ? "page" : undefined}
                className={`inline-flex h-10 items-center rounded-full px-4 text-sm font-medium transition ${
                  actif ? "bg-marque text-white" : "text-attenue hover:bg-surface hover:text-texte"
                }`}
              >
                {libelle}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
