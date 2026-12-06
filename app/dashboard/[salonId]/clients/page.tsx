import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Bouton, Carte, Champ, EnTetePage, Vide } from "@/components/ui";
import { exigerSalon } from "@/lib/salon";
import { formaterTelephone } from "@/lib/telephone";
import { t } from "@/lib/textes";

export const metadata: Metadata = { title: t.clients.titre };

const LIMITE = 100;

type Props = { params: Promise<{ salonId: string }>; searchParams: Promise<{ q?: string | string[] }> };

export default async function PageClients({ params, searchParams }: Props) {
  const [{ salonId }, sp] = await Promise.all([params, searchParams]);
  const { salon, supabase } = await exigerSalon(salonId);
  const q = (typeof sp.q === "string" ? sp.q : "").trim().slice(0, 50);

  let requete = supabase
    .from("clients")
    .select("id, nom, telephone")
    .eq("salon_id", salon.id)
    .is("supprime_le", null)
    .order("nom")
    .limit(LIMITE);
  if (q) {
    // Que des chiffres et séparateurs : recherche par numéro, sinon par nom.
    const numero = /^[+0-9 .()-]+$/.test(q) ? q.replace(/\D/g, "") : "";
    requete = numero ? requete.ilike("telephone", `%${numero}%`) : requete.ilike("nom", `%${q.replace(/[\\%_*]/g, "")}%`);
  }
  const { data } = await requete;
  const clients = data ?? [];

  return (
    <>
      <EnTetePage titre={t.clients.titre} />
      <Form action={`/dashboard/${salon.id}/clients`} className="flex items-end gap-2">
        <div className="grow">
          <Champ key={q} label={t.clients.rechercheLibelle} name="q" type="search" defaultValue={q} />
        </div>
        <Bouton type="submit" variante="contour" className="w-auto!">
          {t.clients.chercher}
        </Bouton>
      </Form>
      {clients.length === 0 ? (
        <Vide>{t.clients.aucun}</Vide>
      ) : (
        <Carte className="p-0 sm:p-0">
          <ul className="divide-y divide-bordure">
            {clients.map((c) => (
              <li key={c.id}>
                <Link href={`/dashboard/${salon.id}/clients/${c.id}`} className="flex flex-col gap-0.5 px-5 py-4 hover:bg-fond">
                  <span className="font-medium">{c.nom}</span>
                  <span className="text-sm text-attenue">{formaterTelephone(c.telephone)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Carte>
      )}
      {clients.length === LIMITE && <p className="text-sm text-attenue">{t.clients.limite(LIMITE)}</p>}
    </>
  );
}
