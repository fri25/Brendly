/** Réglages de réservation, mot de passe oublié, suppression des données d'un client. */
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Email, FournisseurEmail } from "@/lib/email";
import { changerMotDePasse, envoyerLienMotDePasse, LIMITE_PAR_EMAIL_HEURE } from "@/lib/mot-de-passe";
import { schemaReglagesReservation } from "@/lib/validation";
import { admin, anonyme, creerProprietaire, nettoyer, suffixe, type Proprietaire } from "./aide-supabase";

let A: Proprietaire;
let B: Proprietaire;
beforeAll(async () => {
  A = await creerProprietaire("y", 9);
  B = await creerProprietaire("z", 9);
});
afterAll(async () => {
  const p = [A, B].filter(Boolean);
  await nettoyer(p.map((x) => x.salonId), p.map((x) => x.userId));
});

describe("réglages de réservation", () => {
  const base = { confirmationAuto: false, delaiMinH: "2", delaiMaxJ: "60", delaiAnnulationH: "6" };
  it("accepte des valeurs normales", () => expect(schemaReglagesReservation.parse(base).delaiMaxJ).toBe(60));
  it.each([{ delaiMinH: "" }, { delaiMinH: "-1" }, { delaiMaxJ: "0" }, { delaiAnnulationH: "1.5" }, { delaiMinH: "48", delaiMaxJ: "2" }])(
    "refuse %o",
    (x) => expect(schemaReglagesReservation.safeParse({ ...base, ...x }).success).toBe(false),
  );
  it("le propriétaire enregistre, un autre salon non", async () => {
    await B.db.from("salons").update({ delai_annulation_h: 99 }).eq("id", A.salonId);
    const { data } = await A.db.from("salons").update({ confirmation_auto: false }).eq("id", A.salonId).select("confirmation_auto, delai_annulation_h").single();
    expect(data).toEqual({ confirmation_auto: false, delai_annulation_h: 6 });
  });
});

describe("mot de passe oublié", () => {
  const emails: Email[] = [];
  const faux: FournisseurEmail = {
    nom: "test",
    async envoyer(e) {
      emails.push(e);
      return { ok: true, id: "x" };
    },
  };
  const neuf = () =>
    createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  const jeton = () => new URL(emails.at(-1)!.texte.match(/https?:\S+/)![0]).searchParams.get("jeton")!;

  it("envoie un lien qui ne sert qu'une fois", async () => {
    const email = `proprio-y-${suffixe}@test.brendly.local`;
    expect(await envoyerLienMotDePasse(admin, email, randomUUID(), faux)).toBe("envoye");
    expect(emails.at(-1)!.destinataire).toBe(email);
    const j = jeton();
    expect(await changerMotDePasse(neuf(), j, "nouveau-secret-456")).toBe("ok");
    expect(await changerMotDePasse(neuf(), j, "autre-secret-789")).toBe("lien_invalide");
    expect((await neuf().auth.signInWithPassword({ email, password: "nouveau-secret-456" })).error).toBeNull();
    expect((await neuf().auth.signInWithPassword({ email, password: "motdepasse-test-123" })).error).not.toBeNull();
  });

  it("un faux jeton est refusé", async () => {
    expect(await changerMotDePasse(neuf(), "faux", "nouveau-secret-456")).toBe("lien_invalide");
  });

  it("compte inconnu : aucun email ; puis limite par adresse", async () => {
    const n = emails.length;
    const inconnu = `inconnu-${randomUUID()}@test.brendly.local`;
    for (let i = 0; i < LIMITE_PAR_EMAIL_HEURE; i++) {
      expect(await envoyerLienMotDePasse(admin, inconnu, randomUUID(), faux)).toBe("inconnu");
    }
    expect(await envoyerLienMotDePasse(admin, inconnu, randomUUID(), faux)).toBe("limite");
    expect(emails).toHaveLength(n);
  });

  it("le journal anti-spam est invisible", async () => {
    expect((await A.db.from("demandes_mot_de_passe").select("id")).data ?? []).toEqual([]);
  });
});

describe("suppression des données d'un client", () => {
  const supprimer = (p: Proprietaire, id: string) => p.db.rpc("supprimer_donnees_client", { p_client_id: id });

  it("refusée à un autre salon et à un anonyme", async () => {
    expect((await supprimer(B, A.clientId)).data).toBe("introuvable");
    expect((await anonyme.rpc("supprimer_donnees_client", { p_client_id: A.clientId })).error).not.toBeNull();
  });

  it("refusée tant qu'un rendez-vous est à venir", async () => {
    expect((await supprimer(A, A.clientId)).data).toBe("rdv_a_venir");
  });

  it("efface tout ce qui désigne le client, garde le rendez-vous et la note", async () => {
    await admin.from("rendez_vous").update({ statut: "termine" }).eq("id", A.rdvId).throwOnError();
    await admin.from("clients").update({ email: "c@test.brendly.local", notes: "secret" }).eq("id", A.clientId).throwOnError();
    await admin.from("avis").insert({ salon_id: A.salonId, rendez_vous_id: A.rdvId, note: 5, commentaire: "Signé Awa" }).throwOnError();
    const notif = { salon_id: A.salonId, rendez_vous_id: A.rdvId, canal: "sms", contenu: "Client y" };
    await admin
      .from("notifications")
      .insert([
        { ...notif, type: "confirmation", destinataire: "client", telephone: "+22990000001" },
        { ...notif, type: "nouvelle_reservation", destinataire: "salon", telephone: "+22901234567" },
      ])
      .throwOnError();
    await admin.from("tentatives_reservation").insert({ salon_id: A.salonId, ip_hash: "t", telephone: "+22990000001" }).throwOnError();

    expect((await supprimer(A, A.clientId)).data).toBe("ok");

    const { data: c } = await admin.from("clients").select("nom, telephone, email, notes, consentement_sms").eq("id", A.clientId).single();
    expect(c).toEqual({ nom: "Client supprimé", telephone: null, email: null, notes: null, consentement_sms: false });
    const { data: n } = await admin.from("notifications").select("contenu, telephone").eq("rendez_vous_id", A.rdvId).order("type");
    expect(n).toEqual([
      { contenu: null, telephone: null },
      { contenu: null, telephone: "+22901234567" },
    ]);
    expect((await admin.from("avis").select("note, commentaire").eq("rendez_vous_id", A.rdvId).single()).data).toEqual({ note: 5, commentaire: null });
    expect((await admin.from("tentatives_reservation").select("id").eq("salon_id", A.salonId)).data).toEqual([]);
    expect((await admin.from("rendez_vous").select("id").eq("id", A.rdvId)).data).toHaveLength(1);
    // L'autre salon, qui a un client du même numéro, n'est pas touché.
    expect((await admin.from("clients").select("telephone").eq("id", B.clientId).single()).data).toEqual({ telephone: "+22990000001" });
  });
});
