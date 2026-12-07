"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconeChevron } from "@/components/icones";
import { t } from "@/lib/textes";

type Onglet = { segment: string; libelle: string };
/** `deplie` : ouvert d'office (le groupe Compte, court, porte l'abonnement à régler). */
type Groupe = { titre: string; onglets: readonly Onglet[]; deplie?: boolean };

/** Du plus fréquent (le quotidien du salon) au plus rare (le compte). */
const GROUPES: readonly Groupe[] = [
  {
    titre: t.nav.groupeQuotidien,
    onglets: [
      { segment: "agenda", libelle: t.nav.agenda },
      { segment: "clients", libelle: t.nav.clients },
      { segment: "avis", libelle: t.nav.avis },
    ],
  },
  {
    titre: t.nav.groupeConfiguration,
    onglets: [
      { segment: "salon", libelle: t.nav.salon },
      { segment: "services", libelle: t.nav.services },
      { segment: "equipe", libelle: t.nav.equipe },
      { segment: "horaires", libelle: t.nav.horaires },
      { segment: "reservations", libelle: t.nav.reservations },
      { segment: "modeles", libelle: t.nav.modeles },
    ],
  },
  {
    titre: t.nav.groupeCompte,
    deplie: true,
    onglets: [
      { segment: "abonnement", libelle: t.nav.abonnement },
      { segment: "notifications", libelle: t.nav.notifications },
    ],
  },
];

/** Un coiffeur relié au salon ne voit que son planning et ses indisponibilités (F1.5). */
const GROUPES_COIFFEUR: readonly Groupe[] = [
  {
    titre: t.nav.groupeQuotidien,
    onglets: [
      { segment: "agenda", libelle: t.nav.monPlanning },
      { segment: "indisponibilites", libelle: t.nav.mesIndisponibilites },
    ],
  },
];

type Role = "proprietaire" | "coiffeur";

const actifPour = (chemin: string, href: string) => chemin === href || chemin.startsWith(`${href}/`);

/**
 * Navigation du salon, identique sur tous les écrans : identité du salon puis
 * sections groupées en listes dépliables.
 * Grand écran : colonne latérale fixe. Mobile : barre « Menu » qui ouvre le même
 * contenu en panneau latéral (un seul exemplaire des liens dans la page).
 */
export function NavigationSalon({ salonId, nom, slug, role }: { salonId: string; nom: string; slug: string; role: Role }) {
  const chemin = usePathname();
  const groupes = role === "coiffeur" ? GROUPES_COIFFEUR : GROUPES;
  const [ouvert, setOuvert] = useState(false);
  const idPanneau = useId();

  const courant = groupes.flatMap((g) => g.onglets).find((o) => actifPour(chemin, `/dashboard/${salonId}/${o.segment}`));

  // Le panneau mobile se referme à chaque navigation…
  const [cheminVu, setCheminVu] = useState(chemin);
  if (cheminVu !== chemin) {
    setCheminVu(chemin);
    setOuvert(false);
  }

  // … avec Échap, ou si l'écran passe en grand format ; la page derrière ne défile pas pendant qu'il est ouvert.
  useEffect(() => {
    if (!ouvert) return;
    const grand = window.matchMedia("(min-width: 64rem)");
    const fermer = () => setOuvert(false);
    const touche = (e: KeyboardEvent) => e.key === "Escape" && fermer();
    document.addEventListener("keydown", touche);
    grand.addEventListener("change", fermer);
    const debordement = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", touche);
      grand.removeEventListener("change", fermer);
      document.body.style.overflow = debordement;
    };
  }, [ouvert]);

  return (
    <div className="lg:sticky lg:top-20">
      {/* Mobile : barre d'accès au menu, avec la section en cours. */}
      <div className="flex items-center gap-3 lg:hidden">
        <button
          type="button"
          onClick={() => setOuvert(true)}
          aria-expanded={ouvert}
          aria-controls={idPanneau}
          aria-label={t.nav.ouvrirMenu}
          className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-bordure bg-surface text-texte hover:bg-fond"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <div className="flex min-w-0 flex-col">
          <p className="truncate font-bold leading-tight">{nom}</p>
          {courant && <p className="truncate text-sm text-attenue">{courant.libelle}</p>}
        </div>
      </div>

      {ouvert && (
        <div aria-hidden className="fixed inset-0 z-40 bg-texte/40 lg:hidden" onClick={() => setOuvert(false)} />
      )}

      <div
        id={idPanneau}
        className={`${
          ouvert ? "fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] overflow-y-auto bg-surface p-5 shadow-xl" : "hidden"
        } flex-col gap-6 lg:static lg:z-auto lg:flex lg:w-auto lg:max-w-none lg:overflow-visible lg:bg-transparent lg:p-0 lg:shadow-none`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <Link href="/dashboard" className="self-start text-sm text-attenue hover:text-texte">
              ← {t.nav.mesSalons}
            </Link>
            <p className="text-lg font-bold leading-tight break-words">{nom}</p>
            <a
              href={`/${slug}`}
              target="_blank"
              rel="noreferrer"
              title={t.nav.pagePublique}
              className="self-start font-mono text-sm text-attenue break-all underline-offset-4 hover:text-accent hover:underline"
            >
              /{slug} ↗
            </a>
          </div>
          <button
            type="button"
            onClick={() => setOuvert(false)}
            aria-label={t.nav.fermerMenu}
            className="flex size-10 shrink-0 items-center justify-center rounded-full text-attenue hover:bg-fond hover:text-texte lg:hidden"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <nav aria-label="Sections du salon">
          {groupes.length === 1 ? (
            <ListeOnglets salonId={salonId} onglets={groupes[0].onglets} chemin={chemin} />
          ) : (
            <ul className="flex flex-col gap-1">
              {groupes.map((groupe) => (
                <GroupeDepliable key={groupe.titre} salonId={salonId} groupe={groupe} chemin={chemin} />
              ))}
            </ul>
          )}
        </nav>
      </div>
    </div>
  );
}

/** Un groupe de sections, ouvert d'office s'il contient la page en cours (ou s'il est marqué `deplie`). */
function GroupeDepliable({ salonId, groupe, chemin }: { salonId: string; groupe: Groupe; chemin: string }) {
  const contientActif = groupe.onglets.some((o) => actifPour(chemin, `/dashboard/${salonId}/${o.segment}`));
  const [deplie, setDeplie] = useState(contientActif || groupe.deplie === true);
  const id = useId();

  // Arrivée sur une page de ce groupe (lien interne, retour arrière) : on l'ouvre.
  const [cheminVu, setCheminVu] = useState(chemin);
  if (cheminVu !== chemin) {
    setCheminVu(chemin);
    if (contientActif) setDeplie(true);
  }

  return (
    <li className="flex flex-col gap-0.5">
      <button
        type="button"
        onClick={() => setDeplie((d) => !d)}
        aria-expanded={deplie}
        aria-controls={id}
        className="flex h-9 items-center justify-between gap-2 rounded-lg px-3 text-xs font-semibold uppercase tracking-wide text-attenue hover:bg-surface hover:text-texte"
      >
        {groupe.titre}
        <IconeChevron width={16} height={16} className={`transition-transform ${deplie ? "rotate-90" : ""}`} />
      </button>
      <div id={id} hidden={!deplie} className="pb-2">
        <ListeOnglets salonId={salonId} onglets={groupe.onglets} chemin={chemin} />
      </div>
    </li>
  );
}

function ListeOnglets({ salonId, onglets, chemin }: { salonId: string; onglets: readonly Onglet[]; chemin: string }) {
  return (
    <ul className="flex flex-col gap-0.5">
      {onglets.map(({ segment, libelle }) => {
        const href = `/dashboard/${salonId}/${segment}`;
        const actif = actifPour(chemin, href);
        return (
          <li key={segment}>
            <Link
              href={href}
              aria-current={actif ? "page" : undefined}
              className={`flex h-10 items-center rounded-lg px-3 text-sm font-medium transition lg:h-9 ${
                actif ? "bg-marque text-white" : "text-attenue hover:bg-fond hover:text-texte lg:hover:bg-surface"
              }`}
            >
              {libelle}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
