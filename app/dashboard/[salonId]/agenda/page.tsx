import type { Metadata } from "next";
import Link from "next/link";
import { addDays, format, isValid, parseISO, startOfWeek } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { BoutonWhatsApp } from "@/components/bouton-whatsapp";
import { Badge, Carte, EnTetePage, LienBouton } from "@/components/ui";
import { estFerme, jourSemaine } from "@/lib/creneaux";
import { normaliserHeure } from "@/lib/horaires";
import { bornesJour } from "@/lib/reservation";
import { estUuid, exigerAccesSalon } from "@/lib/salon";
import { t } from "@/lib/textes";
import { typeSelonStatut } from "@/lib/whatsapp";
import { COLONNES_RDV_WHATSAPP, lienWhatsAppRdv, messagesFaits, type RdvWhatsApp } from "@/lib/whatsapp-rdv";
import { noterWhatsApp } from "./actions";

export const metadata: Metadata = { title: t.agenda.titre };

type Props = {
  params: Promise<{ salonId: string }>;
  searchParams: Promise<{ vue?: string; date?: string; coiffeur?: string }>;
};

type Rdv = RdvWhatsApp & {
  fin: string;
  statut: keyof typeof t.statuts;
  origine: "en_ligne" | "salon";
  coiffeur_id: string;
};
type Indispo = { id: string; coiffeur_id: string; debut: string; fin: string; motif: string | null };
type Horaire = { coiffeur_id: string; jour_semaine: number; heure_debut: string; heure_fin: string };

export default async function PageAgenda({ params, searchParams }: Props) {
  const [{ salonId }, sp] = await Promise.all([params, searchParams]);
  // Propriétaire : tout le salon. Coiffeur relié : son seul planning (la RLS
  // ne lui renvoie de toute façon que ses rendez-vous).
  const { salon, supabase, role, coiffeurId } = await exigerAccesSalon(salonId);
  const estCoiffeur = role === "coiffeur";
  const fuseau = salon.fuseau_horaire;

  const aujourdhui = formatInTimeZone(new Date(), fuseau, "yyyy-MM-dd");
  const vue = sp.vue === "semaine" ? "semaine" : "jour";
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) && isValid(parseISO(sp.date)) ? sp.date : aujourdhui;
  const coiffeurFiltre = estCoiffeur ? coiffeurId : sp.coiffeur && estUuid(sp.coiffeur) ? sp.coiffeur : null;

  const premierJour = vue === "jour" ? date : format(startOfWeek(parseISO(date), { weekStartsOn: 1 }), "yyyy-MM-dd");
  const jours = Array.from({ length: vue === "jour" ? 1 : 7 }, (_, i) => format(addDays(parseISO(premierJour), i), "yyyy-MM-dd"));
  const debutPeriode = bornesJour(jours[0], fuseau).debut.toISOString();
  const finPeriode = bornesJour(jours.at(-1)!, fuseau).fin.toISOString();

  const { data: coiffeursData } = await supabase
    .from("coiffeurs")
    .select("id, nom, actif")
    .eq("salon_id", salon.id)
    .order("nom");
  const tousCoiffeurs = coiffeursData ?? [];
  const idsCoiffeurs = tousCoiffeurs.map((c) => c.id as string);

  let requeteRdv = supabase
    .from("rendez_vous")
    .select(`${COLONNES_RDV_WHATSAPP}, fin, origine, coiffeur_id`)
    .eq("salon_id", salon.id)
    .lt("debut", finPeriode)
    .gt("fin", debutPeriode)
    .order("debut");
  if (coiffeurFiltre) requeteRdv = requeteRdv.eq("coiffeur_id", coiffeurFiltre);

  // Encart « À rappeler » (propriétaire) : rendez-vous confirmés d'ici la fin de demain.
  const maintenant = new Date();
  const demain = format(addDays(parseISO(aujourdhui), 1), "yyyy-MM-dd");
  const finDemain = bornesJour(demain, fuseau).fin.toISOString();

  const [{ data: rdvs }, { data: indispos }, { data: horaires }, { data: fermetures }, demandes, { data: prochains }, { data: lieu }] = await Promise.all([
    requeteRdv.returns<Rdv[]>(),
    idsCoiffeurs.length
      ? supabase
          .from("indisponibilites")
          .select("id, coiffeur_id, debut, fin, motif")
          .in("coiffeur_id", coiffeurFiltre ? [coiffeurFiltre] : idsCoiffeurs)
          .lt("debut", finPeriode)
          .gt("fin", debutPeriode)
          .order("debut")
          .returns<Indispo[]>()
      : Promise.resolve({ data: [] as Indispo[] }),
    idsCoiffeurs.length
      ? supabase
          .from("horaires_coiffeurs")
          .select("coiffeur_id, jour_semaine, heure_debut, heure_fin")
          .in("coiffeur_id", idsCoiffeurs)
          .order("heure_debut")
          .returns<Horaire[]>()
      : Promise.resolve({ data: [] as Horaire[] }),
    supabase
      .from("fermetures_salon")
      .select("date_debut, date_fin")
      .eq("salon_id", salon.id)
      .lte("date_debut", jours.at(-1)!)
      .gte("date_fin", jours[0]),
    // Demandes en ligne à confirmer, quel que soit le jour affiché : sinon l'agenda du jour
    // peut afficher « Aucun rendez-vous » alors qu'un client attend une réponse pour demain.
    estCoiffeur
      ? Promise.resolve({ data: [] as { debut: string }[], count: 0 })
      : supabase
          .from("rendez_vous")
          .select("debut", { count: "exact" })
          .eq("salon_id", salon.id)
          .eq("statut", "en_attente")
          .gte("debut", new Date().toISOString())
          .order("debut")
          .limit(1),
    estCoiffeur
      ? Promise.resolve({ data: [] as Rdv[] })
      : supabase
          .from("rendez_vous")
          .select(`${COLONNES_RDV_WHATSAPP}, fin, origine, coiffeur_id`)
          .eq("salon_id", salon.id)
          .eq("statut", "confirme")
          .gt("debut", maintenant.toISOString())
          .lt("debut", finDemain)
          .order("debut")
          .returns<Rdv[]>(),
    supabase.from("salons").select("adresse, ville").eq("id", salon.id).single<{ adresse: string | null; ville: string | null }>(),
  ]);

  // WhatsApp : boutons et badges réservés au propriétaire (seul à lire le journal).
  const infosSalon = { ...salon, adresse: lieu?.adresse ?? null, ville: lieu?.ville ?? null };
  const faits = estCoiffeur
    ? new Map<string, Set<string>>()
    : await messagesFaits(supabase, [...new Set([...(rdvs ?? []), ...(prochains ?? [])].map((r) => r.id))]);
  const rappelFait = (r: Rdv) => faits.get(r.id)?.has("rappel") ?? false;
  const whatsapp = (r: Rdv) => {
    const type = typeSelonStatut(r.statut);
    if (estCoiffeur || !type || new Date(r.fin) <= maintenant) return null;
    const href = lienWhatsAppRdv(r, infosSalon, type, maintenant);
    return href ? { href, noter: noterWhatsApp.bind(null, salon.id, r.id, type), libelle: t.agenda.whatsapp.icone(r.clients?.nom ?? "") } : null;
  };
  const aRappeler = (prochains ?? []).filter((r) => !rappelFait(r));
  const nbDemandes = demandes.count ?? 0;
  const premiereDemande = demandes.data?.[0]?.debut as string | undefined;

  const heure = (iso: string) => formatInTimeZone(iso, fuseau, "HH:mm");
  const jourLocal = (iso: string) => formatInTimeZone(iso, fuseau, "yyyy-MM-dd");
  const nomCoiffeur = new Map(tousCoiffeurs.map((c) => [c.id as string, c.nom as string]));
  const base = `/dashboard/${salon.id}/agenda`;
  const lien = (changes: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const valeurs = { vue, date, coiffeur: coiffeurFiltre, ...changes };
    for (const [k, val] of Object.entries(valeurs)) {
      if (val && !(k === "vue" && val === "jour") && !(k === "coiffeur" && estCoiffeur)) p.set(k, val);
    }
    const qs = p.toString();
    return qs ? `${base}?${qs}` : base;
  };
  const decalage = vue === "jour" ? 1 : 7;
  const coiffeursAffiches = tousCoiffeurs.filter(
    (c) => (coiffeurFiltre ? c.id === coiffeurFiltre : c.actif || (rdvs ?? []).some((r) => r.coiffeur_id === c.id)),
  );

  const titrePeriode =
    vue === "jour"
      ? format(parseISO(date), "EEEE d MMMM yyyy", { locale: fr })
      : `${format(parseISO(jours[0]), "d MMM", { locale: fr })} – ${format(parseISO(jours[6]), "d MMM yyyy", { locale: fr })}`;

  return (
    <>
      <EnTetePage
        titre={estCoiffeur ? t.nav.monPlanning : t.agenda.titre}
        action={estCoiffeur ? undefined : <LienBouton href={`${base}/nouveau?date=${date}`}>+ {t.agenda.nouveau}</LienBouton>}
      />

      {nbDemandes > 0 && premiereDemande && (
        <Link
          href={lien({ date: formatInTimeZone(premiereDemande, fuseau, "yyyy-MM-dd"), coiffeur: null })}
          className="flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-sm font-semibold"
        >
          <span>
            {t.agenda.demandesAConfirmer(nbDemandes)}
            <span className="font-normal text-attenue">
              {" · "}
              {t.agenda.prochaineDemande(formatInTimeZone(premiereDemande, fuseau, "EEEE d MMMM 'à' HH:mm", { locale: fr }))}
            </span>
          </span>
          <span aria-hidden>→</span>
        </Link>
      )}

      {aRappeler.length > 0 && (
        <section aria-labelledby="a-rappeler" className="flex flex-col gap-2 rounded-2xl border border-[#1fa855]/40 bg-[#1fa855]/5 p-4">
          <div className="flex flex-col">
            <h2 id="a-rappeler" className="font-semibold">{t.agenda.whatsapp.aRappeler(aRappeler.length)}</h2>
            <p className="text-sm text-attenue">{t.agenda.whatsapp.aRappelerAide}</p>
          </div>
          <ul className="flex flex-col divide-y divide-bordure">
            {aRappeler.map((r) => {
              const wa = whatsapp(r);
              return (
                <li key={r.id} className="flex items-center gap-3 py-2">
                  <Link href={`${base}/${r.id}`} className="flex min-w-0 flex-1 flex-col hover:text-accent">
                    <span className="truncate text-sm font-medium">{r.clients?.nom} · {r.services?.nom}</span>
                    <span className="text-xs text-attenue">
                      {jourLocal(r.debut) === aujourdhui ? t.agenda.whatsapp.aujourdhui : t.agenda.whatsapp.demain} · {heure(r.debut)}
                      {!coiffeurFiltre && ` · ${nomCoiffeur.get(r.coiffeur_id) ?? ""}`}
                    </span>
                  </Link>
                  {wa ? <BoutonWhatsApp href={wa.href} noter={wa.noter} libelle={t.agenda.whatsapp.bouton} /> : <span className="text-xs text-attenue">{t.agenda.whatsapp.sansNumero}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Navigation : vue, période, coiffeur. Tout passe par l'URL (partageable, bouton retour). */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-bordure bg-surface p-1">
            {(["jour", "semaine"] as const).map((v) => (
              <Link
                key={v}
                href={lien({ vue: v })}
                aria-current={vue === v ? "page" : undefined}
                className={`rounded-full px-4 py-1.5 text-sm font-medium ${vue === v ? "bg-marque text-white" : "text-attenue"}`}
              >
                {t.agenda[v]}
              </Link>
            ))}
          </div>
          <Link href={lien({ date: aujourdhui })} className="rounded-full border border-bordure bg-surface px-4 py-2 text-sm font-medium">
            {t.agenda.aujourdhui}
          </Link>
        </div>

        <div className="flex items-center justify-between gap-2">
          <Link
            href={lien({ date: format(addDays(parseISO(date), -decalage), "yyyy-MM-dd") })}
            aria-label={t.agenda.precedent}
            className="flex size-11 items-center justify-center rounded-full border border-bordure bg-surface text-lg"
          >
            ‹
          </Link>
          <p className="text-center font-semibold capitalize">{titrePeriode}</p>
          <Link
            href={lien({ date: format(addDays(parseISO(date), decalage), "yyyy-MM-dd") })}
            aria-label={t.agenda.suivant}
            className="flex size-11 items-center justify-center rounded-full border border-bordure bg-surface text-lg"
          >
            ›
          </Link>
        </div>

        {!estCoiffeur && tousCoiffeurs.length > 1 && (
          <div className="-mx-4 overflow-x-auto px-4">
            <div className="flex gap-2 whitespace-nowrap">
              {[{ id: null, nom: t.agenda.tousCoiffeurs }, ...tousCoiffeurs.map((c) => ({ id: c.id as string, nom: c.nom as string }))].map((c) => (
                <Link
                  key={c.id ?? "tous"}
                  href={lien({ coiffeur: c.id })}
                  aria-current={coiffeurFiltre === c.id ? "page" : undefined}
                  className={`rounded-full px-4 py-2 text-sm font-medium ${
                    coiffeurFiltre === c.id ? "bg-marque text-white" : "border border-bordure bg-surface text-attenue"
                  }`}
                >
                  {c.nom}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      {vue === "jour" ? (
        <div className="flex flex-col gap-4">
          {estFerme(date, fermetures ?? []) && <Badge>{t.agenda.ferme}</Badge>}
          {coiffeursAffiches.map((c) => {
            const plages = (horaires ?? []).filter((h) => h.coiffeur_id === c.id && h.jour_semaine === jourSemaine(date));
            const elements = [
              ...(rdvs ?? []).filter((r) => r.coiffeur_id === c.id).map((r) => ({ type: "rdv" as const, debut: r.debut, rdv: r })),
              ...(indispos ?? []).filter((i) => i.coiffeur_id === c.id).map((i) => ({ type: "indispo" as const, debut: i.debut, indispo: i })),
            ].sort((a, b) => a.debut.localeCompare(b.debut));

            return (
              <section key={c.id} className="flex flex-col gap-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-semibold">{c.nom}</h2>
                  <span className="text-sm text-attenue">
                    {plages.length
                      ? plages.map((p) => `${normaliserHeure(p.heure_debut)}–${normaliserHeure(p.heure_fin)}`).join(", ")
                      : t.agenda.neTravaillePas}
                  </span>
                </div>
                {elements.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-bordure px-4 py-3 text-sm text-attenue">{t.agenda.aucunRdv}</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {elements.map((e) => {
                      const wa = e.type === "rdv" ? whatsapp(e.rdv) : null;
                      return e.type === "rdv" ? (
                        <li key={e.rdv.id} className="flex items-center gap-2">
                          <Link
                            href={`${base}/${e.rdv.id}`}
                            className={`flex min-w-0 flex-1 gap-3 rounded-xl border bg-surface px-4 py-3 hover:border-marque ${
                              e.rdv.statut === "annule" ? "border-bordure opacity-50" : "border-l-4 border-bordure border-l-marque"
                            }`}
                          >
                            <span className="w-14 shrink-0 text-sm font-semibold">
                              {heure(e.rdv.debut)}
                              <br />
                              <span className="font-normal text-attenue">{heure(e.rdv.fin)}</span>
                            </span>
                            <span className="flex min-w-0 flex-col gap-1">
                              <span className={`font-medium ${e.rdv.statut === "annule" ? "line-through" : ""}`}>
                                {e.rdv.clients?.nom}
                              </span>
                              <span className="text-sm text-attenue">{e.rdv.services?.nom}</span>
                              <span className="flex flex-wrap gap-1">
                                <Badge ton={e.rdv.statut === "en_attente" ? "marque" : "neutre"}>{t.statuts[e.rdv.statut]}</Badge>
                                {e.rdv.origine === "en_ligne" && <Badge>{t.agenda.enLigne}</Badge>}
                                {rappelFait(e.rdv) && <Badge>✓ {t.agenda.whatsapp.rappelEnvoye}</Badge>}
                              </span>
                            </span>
                          </Link>
                          {wa && <BoutonWhatsApp href={wa.href} noter={wa.noter} libelle={wa.libelle} variante="icone" />}
                        </li>
                      ) : (
                        // Blocage visuel des pauses et congés (F6.5).
                        <li
                          key={e.indispo.id}
                          className="flex gap-3 rounded-xl bg-bordure/40 px-4 py-3 text-sm text-attenue"
                          style={{ backgroundImage: "repeating-linear-gradient(135deg, transparent 0 8px, rgb(0 0 0 / 0.04) 8px 16px)" }}
                        >
                          <span className="w-14 shrink-0 font-semibold">{heure(e.indispo.debut)}</span>
                          <span>
                            {t.agenda.indisponible} → {jourLocal(e.indispo.fin) === date ? heure(e.indispo.fin) : format(parseISO(jourLocal(e.indispo.fin)), "d MMM", { locale: fr })}
                            {e.indispo.motif && ` · ${e.indispo.motif}`}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {jours.map((j) => {
            const duJour = (rdvs ?? []).filter((r) => jourLocal(r.debut) === j && r.statut !== "annule");
            const indisposDuJour = (indispos ?? []).filter((i) => jourLocal(i.debut) <= j && jourLocal(i.fin) >= j);
            return (
              <li key={j}>
                <Carte className="flex flex-col gap-2 p-4 sm:p-4">
                  <Link href={lien({ vue: "jour", date: j })} className="flex items-center justify-between gap-2 hover:underline">
                    <span className={`font-semibold capitalize ${j === aujourdhui ? "text-accent" : ""}`}>
                      {format(parseISO(j), "EEEE d MMM", { locale: fr })}
                    </span>
                    <span className="text-sm text-attenue">
                      {estFerme(j, fermetures ?? []) ? t.agenda.ferme : t.agenda.rdv(duJour.length)}
                    </span>
                  </Link>
                  {duJour.length > 0 && (
                    <ul className="flex flex-col divide-y divide-bordure text-sm">
                      {duJour.map((r) => {
                        const wa = whatsapp(r);
                        return (
                          <li key={r.id} className="flex items-center gap-2">
                            <Link href={`${base}/${r.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-2 hover:text-accent">
                              <span className="w-12 shrink-0 font-semibold">{heure(r.debut)}</span>
                              <span className="min-w-0 truncate">
                                {r.clients?.nom} · {r.services?.nom}
                                {!coiffeurFiltre && <span className="text-attenue"> · {nomCoiffeur.get(r.coiffeur_id)}</span>}
                              </span>
                              {r.statut === "en_attente" && <Badge ton="marque">{t.statuts.en_attente}</Badge>}
                              {rappelFait(r) && <Badge>✓ {t.agenda.whatsapp.rappelEnvoye}</Badge>}
                            </Link>
                            {wa && <BoutonWhatsApp href={wa.href} noter={wa.noter} libelle={wa.libelle} variante="icone" />}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {indisposDuJour.map((i) => (
                    <p key={i.id} className="rounded-lg bg-bordure/40 px-3 py-1.5 text-xs text-attenue">
                      {t.agenda.indisponible} · {nomCoiffeur.get(i.coiffeur_id)}
                      {i.motif && ` · ${i.motif}`}
                    </p>
                  ))}
                </Carte>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
