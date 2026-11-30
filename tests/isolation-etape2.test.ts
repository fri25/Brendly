/**
 * Isolation de l'étape 2 : horaires, indisponibilités, fermetures,
 * liens coiffeur ↔ service, modèles et photos.
 * Nécessite Supabase local (`npx supabase start`) et .env.local rempli.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import {
  admin,
  anonyme,
  creerProprietaire,
  creerUtilisateur,
  nettoyer,
  type Proprietaire,
  type Utilisateur,
} from "./aide-supabase";

let A: Proprietaire;
let B: Proprietaire;
let coiffeurDeA: Utilisateur; // compte relié au coiffeur principal du salon A
let autreCoiffeurA: string; // second coiffeur du salon A, sans compte

const PLAGES = [
  { jour: 1, debut: "09:00", fin: "12:00" },
  { jour: 1, debut: "14:00", fin: "18:00" },
];
const IMAGE = new Blob([new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80])], { type: "image/webp" });

beforeAll(async () => {
  A = await creerProprietaire("c", 9);
  B = await creerProprietaire("d", 10);

  coiffeurDeA = await creerUtilisateur("Coiffeur Compte A");
  await admin.from("coiffeurs").update({ profile_id: coiffeurDeA.userId }).eq("id", A.coiffeurId).throwOnError();
  const { data } = await admin
    .from("coiffeurs").insert({ salon_id: A.salonId, nom: "Second coiffeur A" })
    .select("id").single().throwOnError();
  autreCoiffeurA = data!.id;
});

afterAll(async () => {
  for (const p of [A, B].filter(Boolean)) {
    const { data: fichiers } = await admin.storage.from("salons").list(`${p.salonId}/modeles`);
    if (fichiers?.length) {
      await admin.storage.from("salons").remove(fichiers.map((f) => `${p.salonId}/modeles/${f.name}`));
    }
  }
  const proprios = [A, B].filter(Boolean);
  await nettoyer(
    proprios.map((p) => p.salonId),
    [...proprios.map((p) => p.userId), coiffeurDeA?.userId].filter(Boolean) as string[],
  );
});

describe("Horaires des coiffeurs", () => {
  it("le propriétaire remplace les horaires de son coiffeur", async () => {
    const { error } = await A.db.rpc("remplacer_horaires_coiffeur", { p_coiffeur_id: A.coiffeurId, p_plages: PLAGES });
    expect(error).toBeNull();
    const { data } = await A.db.from("horaires_coiffeurs").select("*").eq("coiffeur_id", A.coiffeurId);
    expect(data).toHaveLength(2);
  });

  it("refuse deux plages qui se chevauchent le même jour", async () => {
    const { error } = await A.db.rpc("remplacer_horaires_coiffeur", {
      p_coiffeur_id: A.coiffeurId,
      p_plages: [
        { jour: 2, debut: "09:00", fin: "13:00" },
        { jour: 2, debut: "12:00", fin: "18:00" },
      ],
    });
    expect(error?.code).toBe("23P01");
    // Transaction annulée : les horaires précédents sont intacts.
    const { data } = await admin.from("horaires_coiffeurs").select("*").eq("coiffeur_id", A.coiffeurId);
    expect(data).toHaveLength(2);
  });

  it("B ne peut ni remplacer, ni insérer, ni lire les horaires d'un coiffeur de A", async () => {
    const { error: eRpc } = await B.db.rpc("remplacer_horaires_coiffeur", { p_coiffeur_id: A.coiffeurId, p_plages: [] });
    expect(eRpc?.code).toBe("42501");

    const { error: eInsert } = await B.db
      .from("horaires_coiffeurs")
      .insert({ coiffeur_id: A.coiffeurId, jour_semaine: 3, heure_debut: "08:00", heure_fin: "09:00" });
    expect(eInsert).not.toBeNull();

    const { data } = await B.db.from("horaires_coiffeurs").select("*").eq("coiffeur_id", A.coiffeurId);
    expect(data).toEqual([]);

    const { data: verif } = await admin.from("horaires_coiffeurs").select("*").eq("coiffeur_id", A.coiffeurId);
    expect(verif).toHaveLength(2);
  });

  it("un visiteur anonyme ne peut pas appeler la fonction de remplacement", async () => {
    const { error } = await anonyme.rpc("remplacer_horaires_coiffeur", { p_coiffeur_id: A.coiffeurId, p_plages: [] });
    expect(error).not.toBeNull();
  });
});

describe("Indisponibilités", () => {
  const creneau = { debut: "2030-03-01T12:00:00Z", fin: "2030-03-01T13:00:00Z", motif: "Pause" };

  it("B ne peut ni créer ni lire les indisponibilités des coiffeurs de A", async () => {
    await admin.from("indisponibilites").insert({ coiffeur_id: A.coiffeurId, ...creneau }).throwOnError();

    const { error } = await B.db.from("indisponibilites").insert({ coiffeur_id: A.coiffeurId, ...creneau });
    expect(error).not.toBeNull();

    const { data } = await B.db.from("indisponibilites").select("*").eq("coiffeur_id", A.coiffeurId);
    expect(data).toEqual([]);
  });

  it("un coiffeur gère ses propres indisponibilités, pas celles d'un collègue", async () => {
    const { error: ePropre } = await coiffeurDeA.db
      .from("indisponibilites")
      .insert({ coiffeur_id: A.coiffeurId, debut: "2030-03-02T08:00:00Z", fin: "2030-03-02T10:00:00Z" });
    expect(ePropre).toBeNull();

    const { error: eCollegue } = await coiffeurDeA.db
      .from("indisponibilites")
      .insert({ coiffeur_id: autreCoiffeurA, debut: "2030-03-02T08:00:00Z", fin: "2030-03-02T10:00:00Z" });
    expect(eCollegue).not.toBeNull();
  });

  it("un coiffeur ne peut pas modifier les horaires (réservé au propriétaire)", async () => {
    const { error } = await coiffeurDeA.db.rpc("remplacer_horaires_coiffeur", {
      p_coiffeur_id: A.coiffeurId,
      p_plages: [],
    });
    expect(error?.code).toBe("42501");
  });

  it("un visiteur anonyme ne voit aucune indisponibilité", async () => {
    const { data } = await anonyme.from("indisponibilites").select("*");
    expect(data).toEqual([]);
  });
});

describe("Horaires et fermetures du salon", () => {
  it("A définit ses horaires d'ouverture ; ils sont publics", async () => {
    const { error } = await A.db.rpc("remplacer_horaires_salon", { p_salon_id: A.salonId, p_plages: PLAGES });
    expect(error).toBeNull();
    const { data } = await anonyme.from("horaires_salon").select("*").eq("salon_id", A.salonId);
    expect(data).toHaveLength(2);
  });

  it("B ne peut pas modifier les horaires du salon A", async () => {
    const { error } = await B.db.rpc("remplacer_horaires_salon", { p_salon_id: A.salonId, p_plages: [] });
    expect(error?.code).toBe("42501");

    const { error: eInsert } = await B.db
      .from("horaires_salon")
      .insert({ salon_id: A.salonId, jour_semaine: 0, heure_debut: "08:00", heure_fin: "09:00" });
    expect(eInsert).not.toBeNull();

    const { data } = await admin.from("horaires_salon").select("*").eq("salon_id", A.salonId);
    expect(data).toHaveLength(2);
  });

  it("les fermetures sont privées et réservées au propriétaire", async () => {
    const { error } = await A.db
      .from("fermetures_salon")
      .insert({ salon_id: A.salonId, date_debut: "2030-08-01", date_fin: "2030-08-01", motif: "Fête nationale" });
    expect(error).toBeNull();

    const { error: eB } = await B.db
      .from("fermetures_salon")
      .insert({ salon_id: A.salonId, date_debut: "2030-08-02", date_fin: "2030-08-02" });
    expect(eB).not.toBeNull();

    expect((await B.db.from("fermetures_salon").select("*").eq("salon_id", A.salonId)).data).toEqual([]);
    expect((await anonyme.from("fermetures_salon").select("*")).data).toEqual([]);
  });

  it("refuse une fermeture qui finit avant de commencer", async () => {
    const { error } = await A.db
      .from("fermetures_salon")
      .insert({ salon_id: A.salonId, date_debut: "2030-08-05", date_fin: "2030-08-01" });
    expect(error).not.toBeNull();
  });
});

describe("Liens coiffeur ↔ service", () => {
  it("A relie son coiffeur à son service ; B ne voit pas ce lien", async () => {
    const { error } = await A.db
      .from("coiffeurs_services")
      .insert({ salon_id: A.salonId, coiffeur_id: A.coiffeurId, service_id: A.serviceId });
    expect(error).toBeNull();

    const { data } = await B.db.from("coiffeurs_services").select("*").eq("salon_id", A.salonId);
    expect(data).toEqual([]);
  });

  it("B ne peut pas supprimer un lien du salon A", async () => {
    await B.db.from("coiffeurs_services").delete().eq("salon_id", A.salonId);
    const { count } = await admin
      .from("coiffeurs_services")
      .select("*", { count: "exact", head: true })
      .eq("salon_id", A.salonId);
    expect(count).toBe(1);
  });
});

describe("Modèles", () => {
  let modeleActif: string;
  let modeleInactif: string;

  beforeAll(async () => {
    const { data } = await A.db
      .from("modeles")
      .insert([
        // Insertion groupée : PostgREST met null dans les colonnes absentes d'une ligne,
        // d'où des lignes aux colonnes identiques.
        { salon_id: A.salonId, titre: "Knotless", service_id: A.serviceId, actif: true },
        { salon_id: A.salonId, titre: "Brouillon", service_id: null, actif: false },
      ])
      .select("id, actif")
      .throwOnError();
    modeleActif = data!.find((m) => m.actif)!.id;
    modeleInactif = data!.find((m) => !m.actif)!.id;
  });

  it("le catalogue public ne montre que les modèles actifs", async () => {
    const { data } = await anonyme.from("modeles").select("id").eq("salon_id", A.salonId);
    expect(data?.map((m) => m.id)).toEqual([modeleActif]);
    expect(modeleInactif).toBeTruthy();
  });

  it("B ne peut ni modifier ni supprimer un modèle de A", async () => {
    const { data } = await B.db.from("modeles").update({ titre: "Piraté" }).eq("id", modeleActif).select();
    expect(data).toEqual([]);
    await B.db.from("modeles").delete().eq("id", modeleActif);

    const { data: verif } = await admin.from("modeles").select("titre").eq("id", modeleActif).single();
    expect(verif?.titre).toBe("Knotless");
  });

  it("un modèle ne peut pas pointer vers un service d'un autre salon", async () => {
    const { error } = await A.db
      .from("modeles")
      .insert({ salon_id: A.salonId, titre: "Mélange", service_id: B.serviceId });
    expect(error).not.toBeNull();
  });
});

describe("Photos (Supabase Storage)", () => {
  const chemin = () => `${A.salonId}/modeles/${randomUUID()}.webp`;

  it("A envoie une photo dans le dossier de son salon", async () => {
    const { error } = await A.db.storage.from("salons").upload(chemin(), IMAGE, { contentType: "image/webp" });
    expect(error).toBeNull();
  });

  it("B ne peut pas envoyer de photo dans le dossier du salon A", async () => {
    const { error } = await B.db.storage.from("salons").upload(chemin(), IMAGE, { contentType: "image/webp" });
    expect(error).not.toBeNull();
  });

  it("un visiteur anonyme ne peut rien envoyer", async () => {
    const { error } = await anonyme.storage.from("salons").upload(chemin(), IMAGE, { contentType: "image/webp" });
    expect(error).not.toBeNull();
  });

  it("refuse un dossier qui n'est pas un identifiant de salon", async () => {
    const { error } = await A.db.storage
      .from("salons")
      .upload(`pas-un-salon/modeles/${randomUUID()}.webp`, IMAGE, { contentType: "image/webp" });
    expect(error).not.toBeNull();
  });

  it("refuse un type de fichier non autorisé", async () => {
    const { error } = await A.db.storage
      .from("salons")
      .upload(`${A.salonId}/modeles/${randomUUID()}.html`, new Blob(["<script>"], { type: "text/html" }), {
        contentType: "text/html",
      });
    expect(error).not.toBeNull();
  });

  it("B ne peut pas supprimer une photo de A", async () => {
    const c = chemin();
    await A.db.storage.from("salons").upload(c, IMAGE, { contentType: "image/webp" });
    await B.db.storage.from("salons").remove([c]);

    const { data, error } = await admin.storage.from("salons").download(c);
    expect(error).toBeNull();
    expect(data).not.toBeNull();
  });
});
