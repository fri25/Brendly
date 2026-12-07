/**
 * Notifications SMS, tâches planifiées et avis (étape 4) contre Supabase local.
 * Un faux fournisseur SMS enregistre les envois au lieu de les journaliser.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { autoriserCron, envoyerDemandesAvis, envoyerRappels, executerTachesPlanifiees } from "@/lib/cron";
import { deposerAvis } from "@/lib/avis";
import { notifierRdv, relancerEchecs } from "@/lib/notifications";
import { messagesFaits } from "@/lib/whatsapp-rdv";
import type { Email, FournisseurEmail } from "@/lib/email";
import type { FournisseurSms } from "@/lib/sms";
import { admin, anonyme, creerProprietaire, nettoyer, type Proprietaire } from "./aide-supabase";

let A: Proprietaire;
let B: Proprietaire;
let envois: { numero: string; texte: string }[] = [];

const fauxSms: FournisseurSms = {
  nom: "test",
  async envoyer(numero, texte) {
    envois.push({ numero, texte });
    return { ok: true, id: `test-${envois.length}` };
  },
};
const smsEnPanne: FournisseurSms = { nom: "panne", envoyer: async () => ({ ok: false, erreur: "Réseau indisponible" }) };

const H = 3600_000;
// Loin de toutes les dates utilisées par les autres fichiers de test (le cron est global).
const MAINTENANT = new Date("2031-03-03T08:00:00Z");
const decale = (h: number) => new Date(MAINTENANT.getTime() + h * H).toISOString();

/** Rendez-vous d'un client consentant, créé côté serveur. */
async function rdv(debutH: number, statut = "confirme", creeH = -48, dureeH = 1) {
  const telephone = `+2299${Math.floor(Math.random() * 1e7).toString().padStart(7, "0")}`;
  const { data: client } = await admin
    .from("clients").insert({ salon_id: A.salonId, nom: "Fatou", telephone, consentement_sms: true })
    .select("id").single().throwOnError();
  const { data } = await admin
    .from("rendez_vous")
    .insert({
      salon_id: A.salonId,
      client_id: client!.id,
      coiffeur_id: A.coiffeurId,
      service_id: A.serviceId,
      debut: decale(debutH),
      fin: decale(debutH + dureeH),
      statut,
      created_at: decale(creeH),
    })
    .select("id, token_public, code_court").single().throwOnError();
  return data as { id: string; token_public: string; code_court: string };
}

beforeAll(async () => {
  A = await creerProprietaire("i", 9);
  B = await creerProprietaire("j", 9);
});

afterAll(async () => {
  const proprios = [A, B].filter(Boolean);
  await nettoyer(proprios.map((p) => p.salonId), proprios.map((p) => p.userId));
});

beforeEach(() => {
  envois = [];
});

describe("liens courts", () => {
  it("chaque rendez-vous a son code, non modifiable par le salon", async () => {
    const [a, b] = [await rdv(5000), await rdv(5010)];
    expect(a.code_court).toMatch(/^[a-z2-9]{12}$/);
    expect(a.code_court).not.toBe(b.code_court);
    const { error } = await A.db.from("rendez_vous").update({ code_court: "aaaaaaaaaaaa" }).eq("id", a.id);
    expect(error?.code).toBe("42501");
  });

  it("un anonyme ne peut pas lire les codes", async () => {
    expect((await anonyme.from("rendez_vous").select("code_court")).data ?? []).toEqual([]);
  });
});

describe("emails", () => {
  let emails: Email[] = [];
  const fauxEmail: FournisseurEmail = {
    nom: "test",
    async envoyer(e) {
      emails.push(e);
      return { ok: true, id: "email-test" };
    },
  };
  const emailEnPanne: FournisseurEmail = {
    nom: "panne",
    envoyer: async () => {
      throw new Error("Gmail indisponible");
    },
  };
  beforeEach(() => {
    emails = [];
  });
  async function rdvAvecEmail(heure: number, consentement: boolean) {
    const r = await rdv(heure);
    const { data } = await admin.from("rendez_vous").select("client_id").eq("id", r.id).single().throwOnError();
    await admin
      .from("clients")
      .update({ email: "fatou@test.brendly.local", consentement_sms: consentement })
      .eq("id", data!.client_id)
      .throwOnError();
    return r;
  }

  it("part sans consentement SMS, une seule fois", async () => {
    const r = await rdvAvecEmail(6000, false);
    expect(await notifierRdv(admin, r.id, "client", "confirmation", fauxSms, fauxEmail)).toBe("envoye");
    await notifierRdv(admin, r.id, "client", "confirmation", fauxSms, fauxEmail);
    expect(envois).toHaveLength(0);
    expect(emails).toHaveLength(1);
    expect(emails[0].destinataire).toBe("fatou@test.brendly.local");
    expect(emails[0].texte).toContain(`/r/${r.code_court}`);
  });

  it("le salon est prévenu à l'adresse du propriétaire", async () => {
    const r = await rdv(6010);
    await notifierRdv(admin, r.id, "salon", "nouvelle_reservation", fauxSms, fauxEmail);
    expect(emails[0].destinataire).toContain("@test.brendly.local");
  });

  it("une panne ne bloque pas le SMS, puis l'email est retenté", async () => {
    const r = await rdvAvecEmail(6020, true);
    await notifierRdv(admin, r.id, "client", "confirmation", fauxSms, emailEnPanne);
    expect(envois).toHaveLength(1);
    const lire = () =>
      admin.from("notifications").select("statut, tentatives").eq("rendez_vous_id", r.id).eq("canal", "email").single();
    expect((await lire()).data).toEqual({ statut: "echec", tentatives: 1 });
    await relancerEchecs(admin, new Date(), fauxSms, fauxEmail);
    expect((await lire()).data).toEqual({ statut: "envoye", tentatives: 2 });
  });
});

describe("notifierRdv", () => {
  it("n'envoie rien à un client sans consentement, mais le journalise", async () => {
    // Le client de creerProprietaire n'a pas donné son consentement.
    expect(await notifierRdv(admin, A.rdvId, "client", "confirmation", fauxSms)).toBe("ignore");
    expect(envois).toHaveLength(0);
    const { data } = await admin.from("notifications").select("statut, erreur").eq("rendez_vous_id", A.rdvId).eq("type", "confirmation").single();
    expect(data).toEqual({ statut: "ignore", erreur: "Pas de consentement SMS du client" });
  });

  it("sans fournisseur SMS, le message est marqué non envoyé (pas « envoyé »)", async () => {
    const r = await rdv(110);
    // Ni faux SMS ni Gmail : le mode journal par défaut s'applique.
    expect(await notifierRdv(admin, r.id, "client", "confirmation", undefined, null)).toBe("ignore");
    const { data } = await admin.from("notifications").select("statut, erreur").eq("rendez_vous_id", r.id).single();
    expect(data).toEqual({ statut: "ignore", erreur: "Aucun fournisseur SMS : message non envoyé" });
  });

  it("envoie une seule fois le même message, même lancé deux fois en même temps", async () => {
    const r = await rdv(100);
    const resultats = await Promise.all([
      notifierRdv(admin, r.id, "client", "confirmation", fauxSms),
      notifierRdv(admin, r.id, "client", "confirmation", fauxSms),
    ]);
    expect(resultats.sort()).toEqual(["deja_fait", "envoye"]);
    expect(await notifierRdv(admin, r.id, "client", "confirmation", fauxSms)).toBe("deja_fait");
    expect(envois).toHaveLength(1);
    expect(envois[0].texte).toContain(`/r/${r.code_court}`);
  });

  it("le lien de demande d'avis mène à la page d'avis", async () => {
    const r = await rdv(-5, "termine");
    await notifierRdv(admin, r.id, "client", "avis", fauxSms);
    expect(envois[0].texte).toContain(`/a/${r.code_court}`);
    expect(envois[0].texte).not.toContain(r.token_public);
  });

  it("prévient le salon sur son numéro, sauf si les SMS au salon sont désactivés", async () => {
    const r = await rdv(102);
    expect(await notifierRdv(admin, r.id, "salon", "nouvelle_reservation", fauxSms)).toBe("envoye");
    expect(envois.map((e) => e.numero)).toEqual(["+22901234567"]);

    await admin.from("salons").update({ notifier_salon_sms: false }).eq("id", A.salonId).throwOnError();
    expect(await notifierRdv(admin, r.id, "salon", "annulation", fauxSms)).toBe("ignore");
    await admin.from("salons").update({ notifier_salon_sms: true }).eq("id", A.salonId).throwOnError();
    expect(envois).toHaveLength(1);
  });

  it("un échec est journalisé puis retenté par le cron", async () => {
    const r = await rdv(104);
    expect(await notifierRdv(admin, r.id, "client", "deplacement", smsEnPanne)).toBe("echec");
    const { data: avant } = await admin.from("notifications").select("statut, tentatives, erreur").eq("rendez_vous_id", r.id).single();
    expect(avant).toEqual({ statut: "echec", tentatives: 1, erreur: "Réseau indisponible" });

    const bilan = await relancerEchecs(admin, new Date(), fauxSms);
    expect(bilan.envoye).toBeGreaterThanOrEqual(1);
    const { data: apres } = await admin.from("notifications").select("statut, tentatives").eq("rendez_vous_id", r.id).single();
    expect(apres).toEqual({ statut: "envoye", tentatives: 2 });
  });
});

describe("rappels (cron)", () => {
  it("rappelle les rendez-vous confirmés dans les 24 h, une seule fois", async () => {
    const aRappeler = await rdv(20); // dans 20 h, réservé il y a 2 jours
    const tropTot = await rdv(30); // dans 30 h : pas encore
    const reserveTard = await rdv(22, "confirme", -1); // réservé il y a 1 h, fenêtre déjà ouverte
    const annule = await rdv(10, "annule");
    const enAttente = await rdv(12, "en_attente");

    const bilan = await envoyerRappels(admin, MAINTENANT, fauxSms);
    expect(bilan.envoye).toBe(1);

    const { data } = await admin
      .from("notifications")
      .select("rendez_vous_id")
      .eq("type", "rappel")
      .in("rendez_vous_id", [aRappeler.id, tropTot.id, reserveTard.id, annule.id, enAttente.id]);
    expect(data?.map((n) => n.rendez_vous_id)).toEqual([aRappeler.id]);
    expect(envois[0].texte).toMatch(/^Rappel/);

    expect((await envoyerRappels(admin, MAINTENANT, fauxSms)).envoye).toBe(0);
  });

  it("respecte le délai de rappel du salon", async () => {
    await admin.from("salons").update({ delai_rappel_h: 48 }).eq("id", A.salonId).throwOnError();
    const r = await rdv(40, "confirme", -100); // dans 40 h
    const bilan = await envoyerRappels(admin, MAINTENANT, fauxSms);
    await admin.from("salons").update({ delai_rappel_h: 24 }).eq("id", A.salonId).throwOnError();
    expect(bilan.envoye).toBeGreaterThanOrEqual(1);
    expect(envois.some((e) => e.texte.startsWith("Rappel"))).toBe(true);
    const { count } = await admin.from("notifications").select("*", { count: "exact", head: true }).eq("rendez_vous_id", r.id).eq("type", "rappel");
    expect(count).toBe(1);
  });
});

describe("demandes d'avis (cron)", () => {
  it("1 h après la fin d'un rendez-vous terminé, une seule fois", async () => {
    const fini = await rdv(-3, "termine"); // fini il y a 2 h
    const tropRecent = await rdv(-1.5, "termine"); // fini il y a 30 min
    const tropAncien = await rdv(-80, "termine");
    const pasTermine = await rdv(-6, "confirme");

    expect((await envoyerDemandesAvis(admin, MAINTENANT, fauxSms)).envoye).toBe(1);
    const { data } = await admin
      .from("notifications")
      .select("rendez_vous_id")
      .eq("type", "avis")
      .in("rendez_vous_id", [fini.id, tropRecent.id, tropAncien.id, pasTermine.id]);
    expect(data?.map((n) => n.rendez_vous_id)).toEqual([fini.id]);
    expect((await envoyerDemandesAvis(admin, MAINTENANT, fauxSms)).envoye).toBe(0);
  });
});

describe("purge et protection du cron", () => {
  it("purge le journal anti-spam de plus de 7 jours", async () => {
    const maintenant = new Date();
    const { data } = await admin
      .from("tentatives_reservation")
      .insert([
        { salon_id: A.salonId, ip_hash: "vieux", created_at: new Date(maintenant.getTime() - 8 * 24 * H).toISOString() },
        { salon_id: A.salonId, ip_hash: "recent", created_at: new Date(maintenant.getTime() - 24 * H).toISOString() },
      ])
      .select("ip_hash")
      .throwOnError();
    expect(data).toHaveLength(2);

    const bilan = await executerTachesPlanifiees(admin, maintenant, fauxSms);
    expect(bilan.tentativesPurgees).toBeGreaterThanOrEqual(1);
    const { data: restants } = await admin.from("tentatives_reservation").select("ip_hash").eq("salon_id", A.salonId);
    expect(restants?.map((r) => r.ip_hash)).toEqual(["recent"]);
  });

  it("n'autorise que « Bearer CRON_SECRET »", () => {
    expect(autoriserCron("Bearer s3cret", "s3cret")).toBe(true);
    expect(autoriserCron("Bearer autre", "s3cret")).toBe(false);
    expect(autoriserCron("s3cret", "s3cret")).toBe(false);
    expect(autoriserCron(null, "s3cret")).toBe(false);
    expect(autoriserCron("Bearer ", "")).toBe(false); // secret non configuré : toujours refusé
    expect(autoriserCron("Bearer undefined", undefined)).toBe(false);
  });
});

describe("avis", () => {
  it("seulement pour un rendez-vous terminé, une seule fois, avec la bonne adresse", async () => {
    const confirme = await rdv(200);
    expect(await deposerAvis(admin, A.slug, confirme.token_public, 5, null)).toEqual({ ok: false, erreur: "non_termine" });

    const termine = await rdv(-10, "termine");
    expect(await deposerAvis(admin, B.slug, termine.token_public, 5, null)).toEqual({ ok: false, erreur: "introuvable" });
    expect(await deposerAvis(admin, A.slug, termine.token_public, 4, "Très bien")).toEqual({ ok: true, salonId: A.salonId });
    expect(await deposerAvis(admin, A.slug, termine.token_public, 1, "Encore")).toEqual({ ok: false, erreur: "deja_donne" });
  });

  it("la base refuse un avis sur un rendez-vous non terminé, même côté serveur", async () => {
    const r = await rdv(210);
    const { error } = await admin.from("avis").insert({ salon_id: A.salonId, rendez_vous_id: r.id, note: 5 });
    expect(error?.code).toBe("23514");
  });

  describe("signalement et visibilité", () => {
    let avisId: string;

    beforeAll(async () => {
      const r = await rdv(-20, "termine");
      const { data } = await admin
        .from("avis").insert({ salon_id: A.salonId, rendez_vous_id: r.id, note: 1, commentaire: "Mauvais" })
        .select("id").single().throwOnError();
      avisId = data!.id;
    });

    it("le propriétaire signale ; l'avis reste visible publiquement", async () => {
      const { data, error } = await A.db
        .from("avis")
        .update({ signale: true, signale_le: new Date().toISOString() })
        .eq("id", avisId)
        .select("signale");
      expect(error).toBeNull();
      expect(data).toEqual([{ signale: true }]);

      const { data: publics } = await anonyme.from("avis").select("id").eq("id", avisId);
      expect(publics).toHaveLength(1);
    });

    it("le propriétaire ne peut ni modifier la note, ni masquer, ni créer un avis", async () => {
      expect((await A.db.from("avis").update({ note: 5 }).eq("id", avisId)).error).not.toBeNull();
      expect((await A.db.from("avis").update({ masque: true }).eq("id", avisId)).error).not.toBeNull();
      const r = await rdv(-30, "termine");
      expect((await A.db.from("avis").insert({ salon_id: A.salonId, rendez_vous_id: r.id, note: 5 })).error).not.toBeNull();
      expect((await anonyme.from("avis").insert({ salon_id: A.salonId, rendez_vous_id: r.id, note: 5 })).error).not.toBeNull();
    });

    it("B ne peut pas signaler un avis du salon A", async () => {
      const { data } = await B.db.from("avis").update({ signale: false }).eq("id", avisId).select();
      expect(data).toEqual([]);
    });

    it("un avis masqué (décision du super-admin) disparaît de la page publique", async () => {
      await admin.from("avis").update({ masque: true }).eq("id", avisId).throwOnError();
      expect((await anonyme.from("avis").select("id").eq("id", avisId)).data).toEqual([]);
      expect((await A.db.from("avis").select("id").eq("id", avisId)).data).toHaveLength(1);
    });
  });
});

describe("journal des notifications", () => {
  it("lisible par le propriétaire seulement", async () => {
    expect((await A.db.from("notifications").select("id").eq("salon_id", A.salonId)).data?.length).toBeGreaterThan(0);
    expect((await B.db.from("notifications").select("id").eq("salon_id", A.salonId)).data).toEqual([]);
    expect((await anonyme.from("notifications").select("id")).data).toEqual([]);
    expect((await A.db.from("notifications").insert({ salon_id: A.salonId, canal: "sms", type: "rappel" })).error).not.toBeNull();
  });
});

describe("rappels WhatsApp manuels (journal)", () => {
  it("canal whatsapp_manuel accepté, une ligne par type, lisible par le seul propriétaire", async () => {
    const r = await rdv(500);
    const ligne = {
      salon_id: A.salonId,
      rendez_vous_id: r.id,
      canal: "whatsapp_manuel",
      type: "rappel",
      destinataire: "client",
      contenu: "Bonjour Fatou, petit rappel ⏰",
      statut: "envoye",
      envoye_le: MAINTENANT.toISOString(),
    };
    await admin.from("notifications").insert(ligne).throwOnError();
    // Deuxième ouverture : refusée par l'index unique (l'action met alors la ligne à jour).
    expect((await admin.from("notifications").insert(ligne)).error?.code).toBe("23505");

    expect((await messagesFaits(A.db, [r.id])).get(r.id)?.has("rappel")).toBe(true);
    expect((await messagesFaits(B.db, [r.id])).size).toBe(0);
  });

  it("un SMS non envoyé (mode journal) ne compte pas comme rappel fait", async () => {
    const r = await rdv(503);
    await admin
      .from("notifications")
      .insert({ salon_id: A.salonId, rendez_vous_id: r.id, canal: "sms", type: "rappel", destinataire: "client", statut: "ignore" })
      .throwOnError();
    expect((await messagesFaits(A.db, [r.id])).has(r.id)).toBe(false);
  });
});
