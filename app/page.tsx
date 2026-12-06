import { Logo } from "@/components/logo";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Fraunces } from "next/font/google";
import { cacheLife, cacheTag } from "next/cache";
import { IconeCalendrier, IconeHorloge, IconePartager } from "@/components/icones";
import { PiedDePage } from "@/components/pied-de-page";
import { lireParametres } from "@/lib/abonnement-serveur";
import { formaterPrix } from "@/lib/format";
import { creerClientAdmin } from "@/lib/supabase/admin";
import { t } from "@/lib/textes";
// Photos Unsplash (licence Unsplash, usage commercial libre) : voir public/accueil/CREDITS.md.
import photoSalon from "@/public/accueil/salon-tresses.jpg";
import photoMains from "@/public/accueil/mains-tressage.jpg";
import photoTresses from "@/public/accueil/tresses-gros-plan.jpg";
import photoPortrait from "@/public/accueil/portrait-afro.jpg";

export const metadata: Metadata = {
  title: { absolute: t.accueil.metaTitre },
  description: t.accueil.description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "fr_BJ",
    siteName: t.app.nom,
    title: t.accueil.metaTitre,
    description: t.accueil.description,
    url: "/",
  },
  twitter: { card: "summary_large_image", title: t.accueil.metaTitre, description: t.accueil.description },
};

const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap" });
const ta = t.accueil;

/** Prix et essai réglés par le super-admin : en cache, rafraîchis à chaque modification (tag « tarifs »). */
async function lireTarifs() {
  "use cache";
  cacheLife("hours");
  cacheTag("tarifs");
  const p = await lireParametres(creerClientAdmin());
  return { prix: formaterPrix(p.prix_mensuel, p.devise), essaiJours: p.essai_jours };
}

const boutonPlein =
  "inline-flex h-12 items-center justify-center rounded-xl bg-marque px-6 font-semibold text-white shadow-sm transition hover:bg-marque-fonce";
const boutonContour =
  "inline-flex h-12 items-center justify-center rounded-xl border border-bordure bg-surface px-6 font-semibold transition hover:border-marque";

export default async function Accueil() {
  const { prix, essaiJours } = await lireTarifs();
  const ensuite = ta.ensuite(essaiJours);

  return (
    <div className={`${fraunces.variable} flex flex-1 flex-col`}>
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5">
        <Logo taille="lg" />
        <Link href="/connexion" className="inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold hover:bg-surface">
          {ta.ctaConnexion}
        </Link>
      </header>

      <main className="flex flex-col">
        {/* Accroche */}
        <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 pt-8 pb-16 lg:grid-cols-[1.1fr_1fr] lg:pt-16 lg:pb-24">
          <div className="flex flex-col gap-6">
            <p className="self-start rounded-full bg-marque/10 px-3 py-1 text-sm font-semibold text-accent">{ta.surtitre}</p>
            <h1 className="font-display text-4xl leading-[1.08] sm:text-5xl lg:text-6xl">{ta.titre}</h1>
            <p className="max-w-xl text-lg text-attenue">{ta.description}</p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link href="/inscription" className={boutonPlein}>
                {ta.ctaInscription}
              </Link>
              <a href="#tarif" className={boutonContour}>
                {ta.voirTarif}
              </a>
            </div>
            <p className="flex flex-col text-sm text-attenue">
              <span className="font-semibold text-texte">{ta.rassurance}</span>
              <span className="text-xs">{ta.rassurancePrix(prix, ensuite)}</span>
            </p>
          </div>
          <Visuel />
        </section>

        {/* Bénéfices */}
        <section className="border-y border-bordure bg-surface">
          <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-16 md:grid-cols-3">
            <Benefice icone={<IconeCalendrier />} titre={ta.benefices[0].titre} texte={ta.benefices[0].texte} />
            <Benefice icone={<IconeHorloge />} titre={ta.benefices[1].titre} texte={ta.benefices[1].texte} />
            <Benefice icone={<IconePartager />} titre={ta.benefices[2].titre} texte={ta.benefices[2].texte} />
          </div>
        </section>

        {/* Galerie */}
        <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 pt-16 lg:grid-cols-[1fr_1.1fr]">
          <div className="flex flex-col gap-4">
            <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-accent">
              <span aria-hidden className="h-0.5 w-8 rounded-full bg-or" />
              {ta.galerieSurtitre}
            </p>
            <h2 className="font-display text-3xl sm:text-4xl">{ta.galerieTitre}</h2>
            <p className="max-w-md text-lg text-attenue">{ta.galerieTexte}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <div className="relative row-span-2 overflow-hidden rounded-3xl">
              <Image src={photoTresses} alt={ta.galeriePhotos.tresses} fill placeholder="blur" sizes="(min-width: 1024px) 300px, 50vw" className="object-cover" />
            </div>
            <div className="relative aspect-square overflow-hidden rounded-3xl">
              <Image src={photoPortrait} alt={ta.galeriePhotos.portrait} fill placeholder="blur" sizes="(min-width: 1024px) 300px, 50vw" className="object-cover object-top" />
            </div>
            <div className="relative aspect-square overflow-hidden rounded-3xl">
              <Image src={photoMains} alt={ta.galeriePhotos.mains} fill placeholder="blur" sizes="(min-width: 1024px) 300px, 50vw" className="object-cover object-top" />
            </div>
          </div>
        </section>

        {/* Comment ça marche */}
        <section className="mx-auto w-full max-w-6xl px-5 py-16">
          <h2 className="font-display text-3xl sm:text-4xl">{ta.commentTitre}</h2>
          <ol className="mt-8 grid gap-6 md:grid-cols-3">
            {ta.etapes.map((e, i) => (
              <li key={e.titre} className="flex flex-col gap-2 rounded-2xl border border-bordure bg-surface p-6">
                <span className="flex size-9 items-center justify-center rounded-full bg-marque text-sm font-bold text-white">{i + 1}</span>
                <h3 className="text-lg font-semibold">{e.titre}</h3>
                <p className="text-attenue">{e.texte}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Tarif */}
        <section id="tarif" className="scroll-mt-6 bg-sable">
          <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-16 md:grid-cols-2">
            <div className="flex flex-col gap-3">
              <h2 className="font-display text-3xl sm:text-4xl">{ta.tarifTitre}</h2>
              <p className="text-lg text-attenue">{ta.tarifTexte}</p>
              <p className="text-sm text-attenue">{ta.premiersSalons}</p>
            </div>
            <div className="flex flex-col gap-5 rounded-3xl border border-bordure bg-surface p-8 shadow-sm">
              <p className="text-sm font-semibold uppercase tracking-wide text-accent">{ta.gratuit}</p>
              <div className="flex flex-col gap-1">
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-lg text-attenue">{ta.commencez}</span>
                  <span className="text-5xl font-bold">{formaterPrix(0)}</span>
                </p>
                <p className="text-xs text-attenue">{ta.puis(prix, ensuite)}</p>
              </div>
              <ul className="flex flex-col gap-2 text-sm">
                {ta.inclus.map((ligne) => (
                  <li key={ligne} className="flex gap-2">
                    <span aria-hidden className="text-accent">✓</span>
                    {ligne}
                  </li>
                ))}
              </ul>
              <Link href="/inscription" className={boutonPlein}>
                {ta.ctaInscription}
              </Link>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto w-full max-w-3xl px-5 py-16">
          <h2 className="font-display text-3xl sm:text-4xl">{ta.faqTitre}</h2>
          <div className="mt-8 flex flex-col gap-3">
            {ta.faq(prix, ensuite).map((q) => (
              <details key={q.question} className="group rounded-2xl border border-bordure bg-surface px-5 py-4 open:shadow-sm">
                <summary className="-my-2 flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-2 font-semibold [&::-webkit-details-marker]:hidden">
                  {q.question}
                  <span aria-hidden className="text-xl text-attenue transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-attenue">{q.reponse}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Appel final */}
        <section className="mx-auto flex w-full max-w-6xl flex-col items-center gap-5 px-5 pb-20 text-center">
          <h2 className="font-display text-3xl sm:text-4xl">{ta.finTitre}</h2>
          <Link href="/inscription" className={boutonPlein}>
            {ta.ctaInscription}
          </Link>
        </section>
      </main>
      <PiedDePage />
    </div>
  );
}

function Benefice({ icone, titre, texte }: { icone: ReactNode; titre: string; texte: string }) {
  return (
    <div className="flex flex-col gap-3">
      <span className="flex size-11 items-center justify-center rounded-xl bg-marque/10 text-accent">{icone}</span>
      <h3 className="text-lg font-semibold">{titre}</h3>
      <p className="text-attenue">{texte}</p>
    </div>
  );
}

/** Accroche : photo d'un vrai salon, avec l'aperçu de la réservation sur téléphone par-dessus. */
function Visuel() {
  return (
    <div className="relative mx-auto w-full max-w-md sm:max-w-xl">
      {/* Mobile : photo en bandeau, téléphone par-dessus en bas. À partir de sm : côte à côte, superposés. */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[2rem] shadow-xl sm:absolute sm:inset-y-0 sm:left-0 sm:aspect-auto sm:w-[70%]">
        <Image
          src={photoSalon}
          alt={ta.galeriePhotos.salon}
          fill
          preload
          placeholder="blur"
          sizes="(min-width: 640px) 420px, 100vw"
          className="object-cover sm:object-[70%_center]"
        />
        {/* Teinte violette de la charte sur la photo noir et blanc. */}
        <div aria-hidden className="absolute inset-0 bg-linear-to-t from-marque/80 via-marque/30 to-marque/5 mix-blend-multiply" />
        <span aria-hidden className="absolute top-5 left-5 size-3 rounded-full bg-or shadow" />
      </div>
      <div className="relative mx-auto -mt-14 w-[88%] max-w-xs sm:mt-10 sm:mr-0 sm:ml-auto sm:w-[60%] sm:max-w-none">
        <Apercu />
      </div>
    </div>
  );
}

/**
 * Illustration (pas une capture) : la page de réservation d'un salon sur téléphone,
 * et la notification que reçoit le salon. Décorative pour les lecteurs d'écran.
 */
function Apercu() {
  const a = ta.apercu;
  return (
    <div aria-hidden className="relative w-full select-none">
      <div className="rounded-[2.5rem] border-8 border-texte/90 bg-fond p-4 shadow-2xl">
        <div className="flex items-center gap-3 px-1 pb-4">
          <span className="flex size-10 items-center justify-center rounded-full bg-sable font-display text-lg text-accent">A</span>
          <div className="flex flex-col">
            <span className="font-display text-lg leading-tight">{a.salon}</span>
            <span className="text-xs text-attenue">{a.ville}</span>
          </div>
        </div>
        <div className="flex flex-col gap-2 rounded-2xl bg-surface p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-attenue">{a.prestation}</p>
          {a.services.map((s, i) => (
            <div
              key={s.nom}
              className={`flex items-center justify-between rounded-xl border px-3 py-2 text-sm ${i === 0 ? "border-marque bg-marque/5" : "border-bordure"}`}
            >
              <span className="flex flex-col">
                <span className="font-medium">{s.nom}</span>
                <span className="text-xs text-attenue">{s.duree}</span>
              </span>
              <span className="font-semibold">{formaterPrix(s.prix)}</span>
            </div>
          ))}
          <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-attenue">{a.creneaux}</p>
          <div className="grid grid-cols-4 gap-1.5">
            {["09:00", "09:30", "10:00", "11:30", "14:00", "15:30", "16:00", "17:30"].map((h) => (
              <span
                key={h}
                className={`rounded-lg border py-1.5 text-center text-xs font-semibold tabular-nums ${h === "10:00" ? "border-marque bg-marque text-white" : "border-bordure"}`}
              >
                {h}
              </span>
            ))}
          </div>
          <span className="mt-2 rounded-full bg-marque py-2.5 text-center text-sm font-semibold text-white">{a.confirmer}</span>
        </div>
      </div>
      <div className="absolute -bottom-6 -left-4 flex max-w-[15rem] items-start gap-3 rounded-2xl border border-bordure bg-surface p-3 shadow-xl sm:-left-10">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-marque/10 text-accent">
          <IconeCalendrier width={18} height={18} />
        </span>
        <span className="flex flex-col text-xs">
          <span className="font-semibold">{a.notificationTitre}</span>
          <span className="text-attenue">{a.notificationTexte}</span>
        </span>
      </div>
    </div>
  );
}
