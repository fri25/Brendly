import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { format, parseISO } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { CadreSalon } from "@/components/cadre-salon";
import { Squelette } from "@/components/ui";
import { IconeChevron, IconeItineraire, IconeTelephone, IconeWhatsApp } from "@/components/icones";
import { jsonLdSalon, serialiserJsonLd } from "@/lib/donnees-structurees";
import { formaterDuree, formaterPrix } from "@/lib/format";
import { LIENS_LEGAUX } from "@/lib/legal";
import { JOURS, trierPlages } from "@/lib/horaires";
import { etatOuverture } from "@/lib/ouverture";
import { urlPhoto } from "@/lib/photos";
import { formaterTelephone, lienWhatsApp } from "@/lib/telephone";
import { t } from "@/lib/textes";
import { chargerEnTete, chargerVitrine, grouperParCategorie, type EnTeteVitrine } from "@/lib/vitrine";
import { Galerie, type ModeleGalerie } from "./galerie";

type Props = { params: Promise<{ slug: string }> };
const tv = t.vitrine;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const vitrine = await chargerVitrine(slug);
  if (!vitrine) return {};
  const { salon } = vitrine;
  // Ne promet la réservation en ligne que si elle est réellement possible.
  const reservable = vitrine.horaires.length > 0 && vitrine.services.some((s) => vitrine.coiffeursParService[s.id]?.length);
  const nomLieu = `${salon.nom}${salon.ville ? `, ${salon.ville}` : ""}`;
  const description = salon.description ?? (reservable ? tv.metaReservable(nomLieu) : tv.metaVitrine(nomLieu));
  // Sans photo de couverture, l'image Brendly (app/opengraph-image.tsx) : un openGraph
  // défini ici remplace celui du parent, l'image par défaut ne serait pas reprise seule.
  const image = urlPhoto(salon.couverture_url) ?? { url: "/opengraph-image", width: 1200, height: 630, alt: t.app.nom };
  return {
    title: salon.nom,
    description,
    openGraph: { title: salon.nom, description, images: [image] },
    twitter: { card: "summary_large_image", title: salon.nom, description, images: [image] },
  };
}

export default async function PageSalonPublic({ params }: Props) {
  const { slug } = await params;
  // En-tête d'abord (une seule requête légère) : nom et photo s'affichent sans attendre le reste.
  const entete = await chargerEnTete(slug);
  if (!entete) notFound();

  return (
    <CadreSalon couleur={entete.couleur}>
      <main className="mx-auto w-full max-w-3xl pb-32">
        <EnTete salon={entete} note={<Suspense fallback={null}><NoteEnTete slug={slug} /></Suspense>} />
        <Suspense fallback={<CorpsEnChargement />}>
          <Corps slug={slug} />
        </Suspense>
      </main>
    </CadreSalon>
  );
}

function CorpsEnChargement() {
  return (
    <div className="flex flex-col gap-4 px-5 pt-6" aria-busy="true">
      <Squelette className="h-16" />
      <Squelette className="h-64" />
    </div>
  );
}

async function NoteEnTete({ slug }: { slug: string }) {
  const vitrine = await chargerVitrine(slug);
  const avis = vitrine?.avis;
  if (!avis || avis.moyenne === null) return null;
  return (
    <a href="#avis" className="flex items-center gap-2 text-sm">
      <Etoiles note={avis.moyenne} petit />
      <span>
        {avis.moyenne.toFixed(1).replace(".", ",")} · {tv.nbAvis(avis.nombre)}
      </span>
    </a>
  );
}

async function Corps({ slug }: { slug: string }) {
  const vitrine = await chargerVitrine(slug);
  if (!vitrine) notFound();
  const { salon, services, coiffeurs, coiffeursParService, modeles, horaires, fermetures, avis } = vitrine;

  // « Ouvert maintenant » dépend de l'heure : calculé à chaque requête.
  await connection();
  const maintenant = new Date();
  const ouverture = etatOuverture(horaires, fermetures, salon.fuseau_horaire, maintenant);
  const jourCourant = Number(formatInTimeZone(maintenant, salon.fuseau_horaire, "i")) % 7; // ISO : lundi = 1, dimanche = 7

  // Sans horaires d'ouverture, aucun créneau : on ne promet pas la réservation en ligne.
  const reservables = vitrine.horaires.length ? services.filter((s) => coiffeursParService[s.id]?.length) : [];
  const categories = grouperParCategorie(reservables, salon.ordre_categories, t.services.sansCategorie);
  const serviceParId = new Map(services.map((s) => [s.id, s]));
  const galerie: ModeleGalerie[] = modeles.map((m) => {
    const service = m.service_id ? serviceParId.get(m.service_id) : undefined;
    return {
      id: m.id,
      titre: m.titre,
      photo: m.photos[0] ?? null,
      prix: m.prix ?? service?.prix ?? null,
      duree: m.duree_min ?? service?.duree_min ?? null,
      categorie: service?.categorie ?? null,
      reservable: Boolean(m.service_id),
    };
  });
  const lieu = [salon.adresse, salon.ville].filter(Boolean).join(", ");
  const itineraire = lieu
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${salon.nom}, ${lieu}, Bénin`)}`
    : null;
  const plages = trierPlages(horaires);

  return (
    <>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serialiserJsonLd(jsonLdSalon(vitrine, plages)) }} />
        <div className="flex flex-col gap-14 px-5 pt-6">
          {/* Ouverture et contact */}
          <div className="flex flex-col gap-5">
            {plages.length > 0 && (
              <p className="flex items-center gap-2 text-sm">
                <span aria-hidden className={`size-2 rounded-full ${ouverture.ouvert ? "bg-succes" : "bg-attenue"}`} />
                {ouverture.ouvert
                  ? tv.ouvert(ouverture.fermeA)
                  : ouverture.prochaine
                    ? tv.fermeRouvre(ouverture.prochaine.jour, ouverture.prochaine.heure)
                    : tv.ferme}
              </p>
            )}
            <Actions
              whatsapp={salon.whatsapp ? lienWhatsApp(salon.whatsapp, tv.messageWhatsApp(salon.nom)) : null}
              telephone={salon.telephone}
              itineraire={itineraire}
            />
            {reservables.length === 0 && (
              <p className="rounded-2xl border border-bordure bg-surface px-4 py-3 text-sm text-attenue">{tv.pasDeReservation}</p>
            )}
            {salon.description && <p className="text-lg leading-relaxed text-texte/85">{salon.description}</p>}
          </div>

          {galerie.length > 0 && (
            <Section id="modeles" surtitre={tv.surtitreModeles} titre={tv.titreModeles}>
              <Galerie
                slug={salon.slug}
                devise={salon.devise}
                modeles={galerie}
                ordreCategories={grouperParCategorie(services, salon.ordre_categories, t.services.sansCategorie).map(([c]) => c)}
              />
            </Section>
          )}

          {categories.length > 0 && (
            <Section id="prestations" surtitre={tv.surtitreServices} titre={tv.titreServices}>
              <div className="border-t border-bordure">
                {categories.map(([categorie, liste], i) => (
                  <details key={categorie} open={i === 0} className="group border-b border-bordure">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-4">
                      <span className="font-display text-xl">{categorie}</span>
                      <span className="flex items-center gap-2 text-sm text-attenue">
                        {tv.nbPrestations(liste.length)}
                        <IconeChevron className="transition group-open:rotate-90" />
                      </span>
                    </summary>
                    <ul className="-mt-1 pb-3">
                      {liste.map((s) => (
                        <li key={s.id}>
                          <Link
                            href={`/${salon.slug}/reserver?service=${s.id}`}
                            className="-mx-3 flex items-center justify-between gap-4 rounded-xl px-3 py-3 transition hover:bg-sable"
                          >
                            <span className="flex min-w-0 flex-col gap-0.5">
                              <span className="font-medium">{s.nom}</span>
                              {s.description && <span className="line-clamp-2 text-sm text-attenue">{s.description}</span>}
                            </span>
                            <span className="flex shrink-0 items-center gap-2">
                              <span className="flex flex-col items-end">
                                <span className="font-semibold">{formaterPrix(s.prix, salon.devise)}</span>
                                <span className="text-xs text-attenue">{formaterDuree(s.duree_min)}</span>
                              </span>
                              <IconeChevron className="text-accent" width={18} height={18} />
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </details>
                ))}
              </div>
            </Section>
          )}

          {coiffeurs.length > 0 && (
            <Section id="equipe" surtitre={tv.surtitreEquipe} titre={tv.equipe}>
              <ul className="-mx-5 flex gap-5 overflow-x-auto px-5 pb-1">
                {coiffeurs.map((c) => {
                  const photo = urlPhoto(c.photo_url);
                  return (
                    <li key={c.id} className="flex w-24 shrink-0 flex-col items-center gap-2 text-center">
                      {photo ? (
                        <Image src={photo} alt={c.nom} width={96} height={96} sizes="96px" className="size-24 rounded-full object-cover" />
                      ) : (
                        <span aria-hidden className="flex size-24 items-center justify-center rounded-full bg-sable font-display text-3xl text-accent">
                          {c.nom.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <span className="font-display text-base leading-tight">{c.nom}</span>
                      {c.specialites.length > 0 && <span className="text-xs leading-snug text-attenue">{c.specialites.join(", ")}</span>}
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}

          {avis.moyenne !== null && (
            <Section id="avis" surtitre={tv.surtitreAvis} titre={tv.avis}>
              <div className="flex items-end gap-4">
                <span className="font-display text-6xl leading-none">{avis.moyenne.toFixed(1).replace(".", ",")}</span>
                <span className="flex flex-col gap-1 pb-1">
                  <Etoiles note={avis.moyenne} />
                  <span className="text-sm text-attenue">{tv.nbAvis(avis.nombre)}</span>
                </span>
              </div>
              {avis.derniers.length > 0 && (
                <ul className="mt-6 flex flex-col gap-4">
                  {avis.derniers.map((a, i) => (
                    <li key={i} className="border-l-2 border-marque pl-4">
                      <p className="font-display text-lg leading-relaxed italic">« {a.commentaire} »</p>
                      <p className="mt-1.5 flex items-center gap-2 text-sm text-attenue">
                        <Etoiles note={a.note} petit />
                        {format(parseISO(a.created_at), "MMMM yyyy", { locale: fr })}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          )}

          {(plages.length > 0 || lieu) && (
          <Section id="infos" surtitre={tv.surtitreInfos} titre={plages.length > 0 ? tv.horaires : tv.adresse}>
            {plages.length > 0 && (
              <dl className="border-t border-bordure">
                {JOURS.map(({ valeur, nom }) => {
                  const duJour = plages.filter((p) => p.jour === valeur);
                  const estAujourdhui = valeur === jourCourant;
                  return (
                    <div
                      key={valeur}
                      className={`flex justify-between gap-4 border-b border-bordure py-2.5 text-sm ${estAujourdhui ? "font-semibold" : ""}`}
                    >
                      <dt className="flex items-center gap-2">
                        {nom}
                        {estAujourdhui && <span className="text-xs font-medium text-accent">· {tv.aujourdhui}</span>}
                      </dt>
                      <dd className={duJour.length ? "" : "text-attenue"}>
                        {duJour.length ? duJour.map((p) => `${p.debut} – ${p.fin}`).join(", ") : t.horaires.ferme}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            )}
            {lieu && (
              <div className="mt-6 flex flex-col gap-1">
                <p>{lieu}</p>
                {itineraire && (
                  <a href={itineraire} target="_blank" rel="noopener noreferrer" className="self-start text-sm font-semibold text-accent hover:underline">
                    {tv.actionItineraire} →
                  </a>
                )}
                {salon.telephone && (
                  <a href={`tel:${salon.telephone}`} className="self-start text-sm text-attenue hover:text-texte">
                    {formaterTelephone(salon.telephone)}
                  </a>
                )}
              </div>
            )}
          </Section>
          )}
        </div>

        <footer className="mt-16 flex flex-wrap justify-center gap-x-1 px-5 text-center text-xs text-attenue">
          <Link href="/" className="inline-flex min-h-11 items-center px-2 hover:text-texte">
            {tv.propulse}
          </Link>
          {LIENS_LEGAUX.map((l) => (
            <Link key={l.href} href={l.href} className="inline-flex min-h-11 items-center px-2 hover:text-texte">
              {l.libelle}
            </Link>
          ))}
        </footer>

        {reservables.length > 0 && (
          <div className="fixed inset-x-0 bottom-0 z-10 border-t border-bordure bg-fond/90 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
            <Link
              href={`/${salon.slug}/reserver`}
              className="mx-auto flex h-13 w-full max-w-3xl items-center justify-center rounded-full bg-marque text-base font-semibold text-white transition hover:bg-marque-fonce"
            >
              {tv.reserverRdv}
            </Link>
          </div>
        )}
    </>
  );
}

/** En-tête : photo de couverture pleine largeur, ou version typographique sans photo. */
function EnTete({ salon, note }: { salon: EnTeteVitrine; note: ReactNode }) {
  const couverture = urlPhoto(salon.couverture_url);
  const logo = urlPhoto(salon.logo_url);
  const identite = (
    <div className="flex flex-col gap-3">
      {logo && (
        <Image
          src={logo}
          alt={tv.altLogo(salon.nom)}
          width={64}
          height={64}
          sizes="64px"
          preload
          className="size-16 rounded-full bg-surface object-cover ring-2 ring-white/80"
        />
      )}
      {salon.ville && <p className="text-xs font-semibold tracking-[0.2em] uppercase opacity-80">{salon.ville}</p>}
      <h1 className="font-display text-4xl leading-[1.05] sm:text-5xl">{salon.nom}</h1>
      {note}
    </div>
  );

  if (couverture) {
    return (
      <header className="relative h-[min(64vh,480px)] min-h-[340px] overflow-hidden text-white sm:rounded-b-3xl">
        <Image
          src={couverture}
          alt={tv.altCouverture(salon.nom)}
          fill
          sizes="(min-width: 48rem) 48rem, 100vw"
          preload
          className="object-cover"
        />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/10" />
        <div className="absolute inset-x-0 bottom-0 px-5 pb-7">{identite}</div>
      </header>
    );
  }

  return (
    <header className="relative overflow-hidden bg-sable px-5 pt-16 pb-10 sm:rounded-b-3xl">
      <span aria-hidden className="pointer-events-none absolute -top-10 -right-4 font-display text-[13rem] leading-none text-accent/10 select-none">
        {salon.nom.slice(0, 1)}
      </span>
      <div className="relative">{identite}</div>
    </header>
  );
}

function Actions({ whatsapp, telephone, itineraire }: { whatsapp: string | null; telephone: string | null; itineraire: string | null }) {
  const actions: { href: string; libelle: string; icone: ReactNode; externe: boolean }[] = [];
  if (whatsapp) actions.push({ href: whatsapp, libelle: tv.actionWhatsApp, icone: <IconeWhatsApp />, externe: true });
  if (telephone) actions.push({ href: `tel:${telephone}`, libelle: tv.actionAppeler, icone: <IconeTelephone />, externe: false });
  if (itineraire) actions.push({ href: itineraire, libelle: tv.actionItineraire, icone: <IconeItineraire />, externe: true });
  if (actions.length === 0) return null;

  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${actions.length}, minmax(0, 1fr))` }}>
      {actions.map((a) => (
        <a
          key={a.libelle}
          href={a.href}
          {...(a.externe ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          className="flex h-16 flex-col items-center justify-center gap-1 rounded-2xl border border-bordure bg-surface text-sm font-medium transition hover:border-marque hover:text-accent"
        >
          <span className="text-accent">{a.icone}</span>
          {a.libelle}
        </a>
      ))}
    </div>
  );
}

function Section({ id, surtitre, titre, children }: { id: string; surtitre: string; titre: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`titre-${id}`} className="flex scroll-mt-6 flex-col gap-5">
      <div className="flex flex-col gap-1">
        <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">{surtitre}</p>
        <h2 id={`titre-${id}`} className="font-display text-3xl leading-tight">
          {titre}
        </h2>
      </div>
      {children}
    </section>
  );
}

/** Note en étoiles (arrondie à l'étoile la plus proche), lisible par les lecteurs d'écran. */
function Etoiles({ note, petit = false }: { note: number; petit?: boolean }) {
  const pleines = Math.round(note);
  return (
    <span className={`text-accent ${petit ? "text-sm" : "text-lg"} tracking-wider`} role="img" aria-label={`${note.toFixed(1).replace(".", ",")} sur 5`}>
      {"★".repeat(pleines)}
      <span className="text-bordure">{"★".repeat(5 - pleines)}</span>
    </span>
  );
}
