/**
 * Test d'isolation entre salons (critère d'acceptation : « les données d'un salon
 * ne sont jamais visibles depuis un autre salon »).
 *
 * Nécessite Supabase local (`npx supabase start`) et .env.local rempli.
 * Les données de test sont créées avec la clé service_role, puis chaque
 * propriétaire agit avec la clé anon + sa propre session (soumis à la RLS).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!URL || !ANON || !SERVICE) {
  throw new Error(
    "Variables Supabase manquantes : lancez `npx supabase start` et remplissez .env.local (voir .env.example).",
  );
}

const sansSession = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL, SERVICE, sansSession);
const anonyme = createClient(URL, ANON, sansSession);

type Proprietaire = {
  userId: string;
  db: SupabaseClient;
  salonId: string;
  clientId: string;
  serviceId: string;
  coiffeurId: string;
  rdvId: string;
};

const suffixe = randomUUID().slice(0, 8);
const MOT_DE_PASSE = "motdepasse-test-123";

async function creerProprietaire(lettre: "a" | "b", heure: number): Promise<Proprietaire> {
  const email = `proprio-${lettre}-${suffixe}@test.brendly.local`;

  const { data: u, error: eUser } = await admin.auth.admin.createUser({
    email,
    password: MOT_DE_PASSE,
    email_confirm: true,
    // Tentative d'élévation via les métadonnées : doit être ignorée par le trigger.
    user_metadata: { nom: `Proprio ${lettre.toUpperCase()}`, role: "super_admin" },
  });
  if (eUser) throw eUser;

  const db = createClient(URL, ANON, sansSession);
  const { error: eLogin } = await db.auth.signInWithPassword({ email, password: MOT_DE_PASSE });
  if (eLogin) throw eLogin;

  // Le propriétaire crée lui-même son salon (chemin réel de l'application, soumis à la RLS).
  const { data: salon, error: eSalon } = await db
    .from("salons")
    .insert({
      proprietaire_id: u.user.id,
      nom: `Salon ${lettre.toUpperCase()} ${suffixe}`,
      slug: `salon-${lettre}-${suffixe}`,
      ville: "Cotonou",
      telephone: "+22901234567",
    })
    .select("id")
    .single();
  if (eSalon) throw eSalon;

  // Données métier insérées côté serveur (comme le ferait /api/reservations).
  const salonId = salon.id as string;
  const { data: coiffeur } = await admin
    .from("coiffeurs").insert({ salon_id: salonId, nom: `Coiffeur ${lettre}` })
    .select("id").single().throwOnError();
  const { data: service } = await admin
    .from("services").insert({ salon_id: salonId, nom: "Tresses", duree_min: 60, prix: 5000 })
    .select("id").single().throwOnError();
  const { data: client } = await admin
    .from("clients").insert({ salon_id: salonId, nom: `Client ${lettre}`, telephone: "+22990000001" })
    .select("id").single().throwOnError();
  const debut = new Date(Date.UTC(2030, 0, 15, heure));
  const { data: rdv } = await admin
    .from("rendez_vous")
    .insert({
      salon_id: salonId,
      client_id: client!.id,
      coiffeur_id: coiffeur!.id,
      service_id: service!.id,
      debut: debut.toISOString(),
      fin: new Date(debut.getTime() + 3600_000).toISOString(),
    })
    .select("id").single().throwOnError();

  return {
    userId: u.user.id,
    db,
    salonId,
    clientId: client!.id,
    serviceId: service!.id,
    coiffeurId: coiffeur!.id,
    rdvId: rdv!.id,
  };
}

let A: Proprietaire;
let B: Proprietaire;

beforeAll(async () => {
  A = await creerProprietaire("a", 9);
  B = await creerProprietaire("b", 10);
});

afterAll(async () => {
  // Nettoyage : les salons d'abord (proprietaire_id n'est pas en cascade).
  for (const p of [A, B].filter(Boolean)) {
    await admin.from("salons").delete().eq("id", p.salonId);
    await admin.auth.admin.deleteUser(p.userId);
  }
});

describe("Inscription et création de salon", () => {
  it("crée automatiquement le profile, sans tenir compte du rôle envoyé dans les métadonnées", async () => {
    const { data } = await A.db.from("profiles").select("*").eq("id", A.userId).single();
    expect(data?.nom).toBe("Proprio A");
    // 'client' à l'inscription, puis 'proprietaire' après création du salon, jamais super_admin.
    expect(data?.role).toBe("proprietaire");
  });

  it("crée un abonnement d'essai de 30 jours", async () => {
    const { data } = await A.db
      .from("abonnements").select("statut, essai_fin").eq("salon_id", A.salonId).single();
    expect(data?.statut).toBe("essai");
    const jours = (new Date(data!.essai_fin).getTime() - Date.now()) / 86_400_000;
    expect(jours).toBeGreaterThan(29.9);
    expect(jours).toBeLessThanOrEqual(30);
  });
});

describe("Isolation : le propriétaire B face aux données du salon A", () => {
  it("voit la fiche publique du salon A (page /{slug}) mais pas son abonnement", async () => {
    const { data: salon } = await B.db.from("salons").select("id, nom").eq("id", A.salonId);
    expect(salon).toHaveLength(1);

    const { data: abo } = await B.db.from("abonnements").select("*").eq("salon_id", A.salonId);
    expect(abo).toEqual([]);
  });

  it("ne lit aucun client ni rendez-vous du salon A", async () => {
    const { data: clientsA } = await B.db.from("clients").select("*").eq("salon_id", A.salonId);
    expect(clientsA).toEqual([]);

    const { data: rdvA } = await B.db.from("rendez_vous").select("*").eq("salon_id", A.salonId);
    expect(rdvA).toEqual([]);

    // Sans filtre, B ne voit que ses propres données.
    const { data: tousClients } = await B.db.from("clients").select("salon_id");
    expect(tousClients?.every((c) => c.salon_id === B.salonId)).toBe(true);
    const { data: tousRdv } = await B.db.from("rendez_vous").select("salon_id");
    expect(tousRdv?.every((r) => r.salon_id === B.salonId)).toBe(true);
  });

  it("ne peut pas modifier le salon A", async () => {
    const { data } = await B.db
      .from("salons").update({ nom: "Piraté" }).eq("id", A.salonId).select();
    expect(data).toEqual([]);

    const { data: verif } = await admin.from("salons").select("nom").eq("id", A.salonId).single();
    expect(verif?.nom).not.toBe("Piraté");
  });

  it("ne peut pas supprimer le salon A", async () => {
    await B.db.from("salons").delete().eq("id", A.salonId);
    const { count } = await admin
      .from("salons").select("*", { count: "exact", head: true }).eq("id", A.salonId);
    expect(count).toBe(1);
  });

  it("ne peut pas modifier ni supprimer les clients et rendez-vous du salon A", async () => {
    const { data: majClient } = await B.db
      .from("clients").update({ nom: "Piraté" }).eq("id", A.clientId).select();
    expect(majClient).toEqual([]);

    const { data: majRdv } = await B.db
      .from("rendez_vous").update({ statut: "annule" }).eq("id", A.rdvId).select();
    expect(majRdv).toEqual([]);

    await B.db.from("rendez_vous").delete().eq("id", A.rdvId);
    await B.db.from("clients").delete().eq("id", A.clientId);

    const { data: rdv } = await admin.from("rendez_vous").select("statut").eq("id", A.rdvId).single();
    expect(rdv?.statut).toBe("confirme");
    const { data: client } = await admin.from("clients").select("nom").eq("id", A.clientId).single();
    expect(client?.nom).toBe("Client a");
  });

  it("ne peut pas insérer de données dans le salon A", async () => {
    const { error: eClient } = await B.db
      .from("clients").insert({ salon_id: A.salonId, nom: "Intrus", telephone: "+22999999999" });
    expect(eClient).not.toBeNull();

    const { error: eService } = await B.db
      .from("services").insert({ salon_id: A.salonId, nom: "Intrus", duree_min: 30, prix: 0 });
    expect(eService).not.toBeNull();
  });

  it("ne peut pas relier ses données à celles du salon A (clés composées)", async () => {
    // Coiffeur de B + service de A, déclaré dans le salon de B.
    const { error } = await B.db.from("coiffeurs_services").insert({
      salon_id: B.salonId,
      coiffeur_id: B.coiffeurId,
      service_id: A.serviceId,
    });
    expect(error).not.toBeNull();

    // Rendez-vous dans le salon de B pointant vers le client de A.
    const { error: eRdv } = await B.db.from("rendez_vous").insert({
      salon_id: B.salonId,
      client_id: A.clientId,
      coiffeur_id: B.coiffeurId,
      service_id: B.serviceId,
      debut: "2030-02-01T09:00:00Z",
      fin: "2030-02-01T10:00:00Z",
    });
    expect(eRdv).not.toBeNull();
  });

  it("ne peut pas créer un salon au nom de A ni lui transférer le sien", async () => {
    const { error: eCreation } = await B.db.from("salons").insert({
      proprietaire_id: A.userId,
      nom: "Usurpation",
      slug: `usurpation-${suffixe}`,
    });
    expect(eCreation).not.toBeNull();

    const { error: eTransfert } = await B.db
      .from("salons").update({ proprietaire_id: A.userId }).eq("id", B.salonId);
    expect(eTransfert).not.toBeNull();
  });

  it("ne lit pas le profil de A", async () => {
    const { data } = await B.db.from("profiles").select("*").eq("id", A.userId);
    expect(data).toEqual([]);
  });
});

describe("Élévation de privilèges", () => {
  it("un utilisateur ne peut pas se nommer super_admin", async () => {
    const { error } = await B.db.from("profiles").update({ role: "super_admin" }).eq("id", B.userId);
    expect(error).not.toBeNull();

    const { data } = await admin.from("profiles").select("role").eq("id", B.userId).single();
    expect(data?.role).toBe("proprietaire");
  });

  it("un propriétaire ne peut pas modifier son propre abonnement", async () => {
    const { data } = await A.db
      .from("abonnements").update({ statut: "actif" }).eq("salon_id", A.salonId).select();
    expect(data).toEqual([]);

    const { data: abo } = await admin.from("abonnements").select("statut").eq("salon_id", A.salonId).single();
    expect(abo?.statut).toBe("essai");
  });
});

describe("Visiteur anonyme", () => {
  it("ne lit ni clients, ni rendez-vous, ni abonnements, ni profils", async () => {
    for (const table of ["clients", "rendez_vous", "abonnements", "profiles"]) {
      const { data } = await anonyme.from(table).select("*");
      expect(data, table).toEqual([]);
    }
  });

  it("ne peut pas créer de salon", async () => {
    const { error } = await anonyme
      .from("salons").insert({ proprietaire_id: A.userId, nom: "Anonyme", slug: `anonyme-${suffixe}` });
    expect(error).not.toBeNull();
  });
});

describe("Garde-fous de la base", () => {
  it("refuse un slug réservé", async () => {
    const { error } = await B.db
      .from("salons").insert({ proprietaire_id: B.userId, nom: "Test", slug: "dashboard" });
    expect(error).not.toBeNull();
  });

  it("refuse deux rendez-vous qui se chevauchent pour un même coiffeur", async () => {
    const { error } = await B.db.from("rendez_vous").insert({
      salon_id: B.salonId,
      client_id: B.clientId,
      coiffeur_id: B.coiffeurId,
      service_id: B.serviceId,
      debut: "2030-01-15T10:30:00Z", // chevauche le rdv de 10h à 11h
      fin: "2030-01-15T11:30:00Z",
    });
    expect(error?.code).toBe("23P01"); // exclusion_violation
  });
});
