/**
 * Isolation de l'étape 3 : droits resserrés des coiffeurs sur les clients et
 * rendez-vous, et journal anti-spam inaccessible depuis le navigateur.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anonyme, creerProprietaire, creerUtilisateur, nettoyer, type Proprietaire, type Utilisateur } from "./aide-supabase";

let A: Proprietaire;
let B: Proprietaire;
let coiffeur: Utilisateur; // compte relié au coiffeur principal de A
let collegue: { coiffeurId: string; clientId: string; rdvId: string }; // autre coiffeur de A

beforeAll(async () => {
  A = await creerProprietaire("g", 9);
  B = await creerProprietaire("h", 9);
  coiffeur = await creerUtilisateur("Coiffeur Agenda");
  await admin.from("coiffeurs").update({ profile_id: coiffeur.userId }).eq("id", A.coiffeurId).throwOnError();

  const { data: c } = await admin.from("coiffeurs").insert({ salon_id: A.salonId, nom: "Collègue" }).select("id").single().throwOnError();
  const { data: cl } = await admin
    .from("clients").insert({ salon_id: A.salonId, nom: "Client du collègue", telephone: "+22990000002" })
    .select("id").single().throwOnError();
  const { data: r } = await admin
    .from("rendez_vous")
    .insert({
      salon_id: A.salonId,
      client_id: cl!.id,
      coiffeur_id: c!.id,
      service_id: A.serviceId,
      debut: "2030-01-15T09:00:00Z",
      fin: "2030-01-15T10:00:00Z",
    })
    .select("id").single().throwOnError();
  collegue = { coiffeurId: c!.id, clientId: cl!.id, rdvId: r!.id };
});

afterAll(async () => {
  const proprios = [A, B].filter(Boolean);
  await nettoyer(
    proprios.map((p) => p.salonId),
    [...proprios.map((p) => p.userId), coiffeur?.userId].filter(Boolean) as string[],
  );
});

describe("un coiffeur et l'agenda", () => {
  it("voit ses rendez-vous, pas ceux de ses collègues", async () => {
    const { data } = await coiffeur.db.from("rendez_vous").select("id");
    expect(data?.map((r) => r.id)).toEqual([A.rdvId]);
  });

  it("voit les clients de ses rendez-vous, pas les autres", async () => {
    const { data } = await coiffeur.db.from("clients").select("id");
    expect(data?.map((c) => c.id)).toEqual([A.clientId]);
  });

  it("peut marquer son rendez-vous terminé ou absent", async () => {
    const { data, error } = await coiffeur.db.from("rendez_vous").update({ statut: "termine" }).eq("id", A.rdvId).select("statut");
    expect(error).toBeNull();
    expect(data).toEqual([{ statut: "termine" }]);
    await admin.from("rendez_vous").update({ statut: "confirme" }).eq("id", A.rdvId).throwOnError();
  });

  it("ne peut ni annuler, ni déplacer, ni réattribuer son rendez-vous", async () => {
    const annuler = await coiffeur.db.from("rendez_vous").update({ statut: "annule" }).eq("id", A.rdvId);
    expect(annuler.error?.code).toBe("42501");

    const deplacer = await coiffeur.db
      .from("rendez_vous")
      .update({ debut: "2030-01-15T11:00:00Z", fin: "2030-01-15T12:00:00Z" })
      .eq("id", A.rdvId);
    expect(deplacer.error?.code).toBe("42501");

    const reattribuer = await coiffeur.db.from("rendez_vous").update({ coiffeur_id: collegue.coiffeurId }).eq("id", A.rdvId);
    expect(reattribuer.error).not.toBeNull();

    const { data } = await admin.from("rendez_vous").select("statut, debut, coiffeur_id").eq("id", A.rdvId).single();
    expect(data).toEqual({ statut: "confirme", debut: "2030-01-15T09:00:00+00:00", coiffeur_id: A.coiffeurId });
  });

  it("ne peut pas modifier le rendez-vous d'un collègue", async () => {
    const { data } = await coiffeur.db.from("rendez_vous").update({ statut: "termine" }).eq("id", collegue.rdvId).select();
    expect(data).toEqual([]);
  });

  it("ne peut ni créer ni supprimer de rendez-vous, ni modifier un client", async () => {
    const creation = await coiffeur.db.from("rendez_vous").insert({
      salon_id: A.salonId,
      client_id: A.clientId,
      coiffeur_id: A.coiffeurId,
      service_id: A.serviceId,
      debut: "2030-02-01T09:00:00Z",
      fin: "2030-02-01T10:00:00Z",
    });
    expect(creation.error).not.toBeNull();

    await coiffeur.db.from("rendez_vous").delete().eq("id", A.rdvId);
    const { count } = await admin.from("rendez_vous").select("*", { count: "exact", head: true }).eq("id", A.rdvId);
    expect(count).toBe(1);

    const { data } = await coiffeur.db.from("clients").update({ nom: "Modifié" }).eq("id", A.clientId).select();
    expect(data).toEqual([]);
  });

  it("le propriétaire garde tous les droits", async () => {
    const { data, error } = await A.db
      .from("rendez_vous")
      .update({ debut: "2030-01-15T08:00:00Z", fin: "2030-01-15T09:00:00Z" })
      .eq("id", A.rdvId)
      .select("id");
    expect(error).toBeNull();
    expect(data).toHaveLength(1);

    const annuler = await A.db.from("rendez_vous").update({ statut: "annule" }).eq("id", collegue.rdvId);
    expect(annuler.error).toBeNull();
  });
});

describe("réservations publiques et anti-spam", () => {
  it("un visiteur anonyme ne peut écrire ni client ni rendez-vous (tout passe par le serveur)", async () => {
    const client = await anonyme.from("clients").insert({ salon_id: A.salonId, nom: "Anonyme", telephone: "+22990000099" });
    expect(client.error).not.toBeNull();

    const rdv = await anonyme.from("rendez_vous").insert({
      salon_id: A.salonId,
      client_id: A.clientId,
      coiffeur_id: A.coiffeurId,
      service_id: A.serviceId,
      debut: "2030-02-02T09:00:00Z",
      fin: "2030-02-02T10:00:00Z",
    });
    expect(rdv.error).not.toBeNull();
  });

  it("le journal anti-spam n'est lisible ni modifiable par personne côté navigateur", async () => {
    await admin.from("tentatives_reservation").insert({ salon_id: A.salonId, ip_hash: "test", telephone: "+22990000003" }).throwOnError();

    for (const db of [anonyme, A.db, B.db, coiffeur.db]) {
      expect((await db.from("tentatives_reservation").select("*")).data).toEqual([]);
      expect((await db.from("tentatives_reservation").insert({ salon_id: A.salonId, ip_hash: "x" })).error).not.toBeNull();
    }
  });
});
