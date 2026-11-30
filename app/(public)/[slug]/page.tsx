import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formaterDuree, formaterPrix } from "@/lib/format";
import { JOURS, trierPlages } from "@/lib/horaires";
import { urlPhoto } from "@/lib/photos";
import { t } from "@/lib/textes";
import { chargerVitrine, type VitrineService } from "@/lib/vitrine";
import { Galerie, type ModeleGalerie } from "./galerie";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const vitrine = await chargerVitrine(slug);
  if (!vitrine) return {};
  return {
    title: vitrine.salon.nom,
    description: vitrine.salon.description ?? `${vitrine.salon.nom}${vitrine.salon.ville ? `, ${vitrine.salon.ville}` : ""} : réservez en ligne.`,
  };
}

export default async function PageSalonPublic({ params }: Props) {
  const { slug } = await params;
  const vitrine = await chargerVitrine(slug);
  if (!vitrine) notFound();
  const { salon, services, coiffeurs, coiffeursParService, modeles, horaires } = vitrine;

  const reservables = services.filter((s) => coiffeursParService[s.id]?.length);
  const parCategorie = new Map<string, VitrineService[]>();
  for (const s of reservables) {
    const cat = s.categorie ?? t.services.sansCategorie;
    parCategorie.set(cat, [...(parCategorie.get(cat) ?? []), s]);
  }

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

  const plages = trierPlages(horaires);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pb-28 pt-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold leading-tight">{salon.nom}</h1>
        {(salon.adresse || salon.ville) && (
          <p className="text-attenue">{[salon.adresse, salon.ville].filter(Boolean).join(", ")}</p>
        )}
        {salon.description && <p className="text-lg">{salon.description}</p>}
        {salon.telephone && (
          <a href={`tel:${salon.telephone}`} className="self-start text-sm font-semibold text-marque hover:underline">
            {t.vitrine.appeler} : {salon.telephone}
          </a>
        )}
      </header>

      {parCategorie.size > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="titre-services">
          <h2 id="titre-services" className="text-xl font-bold">
            {t.vitrine.services}
          </h2>
          {[...parCategorie].map(([categorie, liste]) => (
            <div key={categorie} className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-attenue">{categorie}</h3>
              <ul className="divide-y divide-bordure overflow-hidden rounded-2xl border border-bordure bg-surface">
                {liste.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="flex min-w-0 flex-col">
                      <span className="font-medium">{s.nom}</span>
                      <span className="text-sm text-attenue">
                        {formaterDuree(s.duree_min)} · {formaterPrix(s.prix, salon.devise)}
                      </span>
                    </span>
                    <Link
                      href={`/${salon.slug}/reserver?service=${s.id}`}
                      className="inline-flex h-10 shrink-0 items-center rounded-xl border border-marque px-3 text-sm font-semibold text-marque hover:bg-marque hover:text-white"
                    >
                      {t.vitrine.reserver}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {galerie.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="titre-modeles">
          <h2 id="titre-modeles" className="text-xl font-bold">
            {t.vitrine.modeles}
          </h2>
          <Galerie slug={salon.slug} devise={salon.devise} modeles={galerie} />
        </section>
      )}

      {coiffeurs.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="titre-equipe">
          <h2 id="titre-equipe" className="text-xl font-bold">
            {t.vitrine.equipe}
          </h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {coiffeurs.map((c) => {
              const photo = urlPhoto(c.photo_url);
              return (
                <li key={c.id} className="flex flex-col items-center gap-2 text-center">
                  {photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photo} alt={c.nom} loading="lazy" className="size-20 rounded-full object-cover" />
                  ) : (
                    <span aria-hidden className="flex size-20 items-center justify-center rounded-full bg-marque/10 text-2xl font-bold text-marque">
                      {c.nom.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="font-medium">{c.nom}</span>
                  {c.specialites.length > 0 && <span className="text-xs text-attenue">{c.specialites.join(" · ")}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {plages.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="titre-horaires">
          <h2 id="titre-horaires" className="text-xl font-bold">
            {t.vitrine.horaires}
          </h2>
          <dl className="divide-y divide-bordure rounded-2xl border border-bordure bg-surface">
            {JOURS.map(({ valeur, nom }) => {
              const duJour = plages.filter((p) => p.jour === valeur);
              return (
                <div key={valeur} className="flex justify-between gap-4 px-4 py-2.5 text-sm">
                  <dt className="font-medium">{nom}</dt>
                  <dd className="text-right text-attenue">
                    {duJour.length ? duJour.map((p) => `${p.debut} – ${p.fin}`).join(", ") : t.horaires.ferme}
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>
      )}

      {reservables.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 border-t border-bordure bg-surface/95 p-4 backdrop-blur">
          <Link
            href={`/${salon.slug}/reserver`}
            className="mx-auto flex h-12 w-full max-w-3xl items-center justify-center rounded-xl bg-marque text-base font-semibold text-white hover:bg-marque-fonce"
          >
            {t.vitrine.reserver}
          </Link>
        </div>
      )}
    </main>
  );
}
