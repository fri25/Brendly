import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import { BoutonSupprimer } from "@/components/bouton-supprimer";
import { Badge, Carte, LienRetour } from "@/components/ui";
import { estUuid, exigerSalon } from "@/lib/salon";
import { formaterTelephone } from "@/lib/telephone";
import { t } from "@/lib/textes";
import { supprimerDonneesClient } from "../actions";

export const metadata: Metadata = { title: t.clients.fiche };

type Rdv = { id: string; debut: string; statut: keyof typeof t.statuts; services: { nom: string } | null };

export default async function PageClient({ params }: { params: Promise<{ salonId: string; clientId: string }> }) {
  const { salonId, clientId } = await params;
  if (!estUuid(clientId)) notFound();
  const { salon, supabase } = await exigerSalon(salonId);

  const [{ data: client }, { data: rdvs }] = await Promise.all([
    supabase
      .from("clients")
      .select("id, nom, telephone, email")
      .eq("id", clientId)
      .eq("salon_id", salon.id)
      .is("supprime_le", null)
      .maybeSingle(),
    supabase
      .from("rendez_vous")
      .select("id, debut, statut, services(nom)")
      .eq("salon_id", salon.id)
      .eq("client_id", clientId)
      .order("debut", { ascending: false })
      .limit(20)
      .returns<Rdv[]>(),
  ]);
  if (!client) notFound();

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <LienRetour href={`/dashboard/${salon.id}/clients`} />
      <Carte className="flex flex-col gap-1">
        <h1 className="text-xl font-bold">{client.nom}</h1>
        <a href={`tel:${client.telephone}`} className="text-sm font-semibold text-accent hover:underline">
          {formaterTelephone(client.telephone)}
        </a>
        {client.email && <span className="text-sm text-attenue">{client.email}</span>}
      </Carte>

      <Carte className="flex flex-col gap-2">
        <h2 className="text-lg font-bold">{t.clients.derniersRdv}</h2>
        {!rdvs?.length ? (
          <p className="text-sm text-attenue">{t.agenda.aucunRdv}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-bordure text-sm">
            {rdvs.map((r) => (
              <li key={r.id}>
                <Link href={`/dashboard/${salon.id}/agenda/${r.id}`} className="flex items-center justify-between gap-2 py-2 hover:text-accent">
                  <span>
                    {formatInTimeZone(r.debut, salon.fuseau_horaire, "d MMM yyyy HH:mm", { locale: fr })} · {r.services?.nom}
                  </span>
                  <Badge>{t.statuts[r.statut]}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Carte>

      <Carte className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t.clients.supprimerTitre}</h2>
        <p className="text-sm text-attenue">{t.clients.supprimerAide}</p>
        <BoutonSupprimer
          action={supprimerDonneesClient.bind(null, salon.id, client.id)}
          libelle={t.clients.supprimer}
          confirmation={t.clients.confirmer(client.nom)}
        />
      </Carte>
    </div>
  );
}
