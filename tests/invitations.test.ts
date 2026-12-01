/**
 * F1.5 : invitation des coiffeurs et accès limité.
 * Vérifie en base (RLS + triggers + fonction d'acceptation) qu'un lien
 * d'invitation ne peut ouvrir que ce qu'il doit, et une seule fois.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anonyme, creerProprietaire, creerUtilisateur, nettoyer, type Proprietaire, type Utilisateur } from "./aide-supabase";

let A: Proprietaire;
let B: Proprietaire;
let invite: Utilisateur; // la personne qui reçoit le lien
let intrus: Utilisateur; // un autre compte quelconque
let autreFiche: string; // second coiffeur du salon A

async function inviter(coiffeurId: string, salonId = A.salonId, db = A.db) {
  await admin.from("invitations_coiffeurs").delete().eq("coiffeur_id", coiffeurId);
  const res = await db.from("invitations_coiffeurs").insert({ salon_id: salonId, coiffeur_id: coiffeurId }).select("token").single();
  return res;
}

async function accepter(u: Utilisateur, token: string) {
  const { data, error } = await u.db.rpc("accepter_invitation_coiffeur", { p_token: token });
  expect(error).toBeNull();
  return data as { statut: string; salon_id?: string };
}

beforeAll(async () => {
  A = await creerProprietaire("i", 9);
  B = await creerProprietaire("j", 9);
  invite = await creerUtilisateur("Coiffeur Invite");
  intrus = await creerUtilisateur("Intrus");
  const { data } = await admin.from("coiffeurs").insert({ salon_id: A.salonId, nom: "Seconde fiche" }).select("id").single().throwOnError();
  autreFiche = data!.id;
});

afterAll(async () => {
  const proprios = [A, B].filter(Boolean);
  await nettoyer(
    proprios.map((p) => p.salonId),
    [...proprios.map((p) => p.userId), invite?.userId, intrus?.userId].filter(Boolean) as string[],
  );
});

describe("création des invitations", () => {
  it("le propriétaire invite un coiffeur de son salon", async () => {
    const { data, error } = await inviter(A.coiffeurId);
    expect(error).toBeNull();
    expect(data?.token).toBeTruthy();
  });

  it("un autre propriétaire ne peut ni inviter ni lire pour ce salon", async () => {
    const res = await inviter(A.coiffeurId, A.salonId, B.db);
    expect(res.error).not.toBeNull();
    // Fiche de A rattachée au salon de B : refusée par la cohérence salon/fiche.
    const croise = await inviter(A.coiffeurId, B.salonId, B.db);
    expect(croise.error).not.toBeNull();

    await inviter(A.coiffeurId);
    const lecture = await B.db.from("invitations_coiffeurs").select("token").eq("salon_id", A.salonId);
    expect(lecture.data).toEqual([]);
  });

  it("ni un anonyme ni un compte quelconque ne lit les jetons", async () => {
    await inviter(A.coiffeurId);
    expect((await anonyme.from("invitations_coiffeurs").select("token")).data ?? []).toEqual([]);
    expect((await intrus.db.from("invitations_coiffeurs").select("token")).data).toEqual([]);
  });

  it("un anonyme ne peut pas accepter", async () => {
    const { data } = await inviter(A.coiffeurId);
    const { error } = await anonyme.rpc("accepter_invitation_coiffeur", { p_token: data!.token });
    expect(error).not.toBeNull();
  });
});

describe("le propriétaire ne relie jamais un compte lui-même", () => {
  it("refus de poser un profile_id sur une fiche", async () => {
    const { error } = await A.db.from("coiffeurs").update({ profile_id: intrus.userId }).eq("id", autreFiche);
    expect(error?.code).toBe("42501");
  });

  it("refus de créer une fiche déjà reliée", async () => {
    const { error } = await A.db.from("coiffeurs").insert({ salon_id: A.salonId, nom: "Pirate", profile_id: intrus.userId });
    expect(error?.code).toBe("42501");
  });
});

describe("acceptation", () => {
  it("un jeton inconnu ou expiré est refusé", async () => {
    expect((await accepter(invite, crypto.randomUUID())).statut).toBe("invalide");

    const { data } = await inviter(A.coiffeurId);
    await admin
      .from("invitations_coiffeurs")
      .update({ created_at: "2020-01-01T00:00:00Z", expire_le: "2020-01-08T00:00:00Z" })
      .eq("token", data!.token)
      .throwOnError();
    expect((await accepter(invite, data!.token)).statut).toBe("invalide");
  });

  it("le propriétaire ne s'invite pas dans son propre salon", async () => {
    const { data } = await inviter(A.coiffeurId);
    expect((await accepter(A, data!.token)).statut).toBe("proprietaire");
  });

  it("avant acceptation, la personne invitée ne voit rien du salon", async () => {
    expect((await invite.db.from("rendez_vous").select("id")).data).toEqual([]);
    expect((await invite.db.from("clients").select("id")).data).toEqual([]);
  });

  it("l'acceptation relie le compte et donne l'accès limité", async () => {
    const { data } = await inviter(A.coiffeurId);
    const res = await accepter(invite, data!.token);
    expect(res).toEqual({ statut: "ok", salon_id: A.salonId });

    const { data: fiche } = await admin.from("coiffeurs").select("profile_id").eq("id", A.coiffeurId).single();
    expect(fiche?.profile_id).toBe(invite.userId);
    const { data: profil } = await admin.from("profiles").select("role").eq("id", invite.userId).single();
    expect(profil?.role).toBe("coiffeur");

    // Ses rendez-vous et ses clients, rien de plus.
    expect((await invite.db.from("rendez_vous").select("id")).data?.map((r) => r.id)).toEqual([A.rdvId]);
    expect((await invite.db.from("clients").select("id")).data?.map((c) => c.id)).toEqual([A.clientId]);
    // Ni abonnement, ni journal SMS, ni invitations, ni données du salon B.
    expect((await invite.db.from("abonnements").select("id")).data).toEqual([]);
    expect((await invite.db.from("notifications").select("id")).data).toEqual([]);
    expect((await invite.db.from("invitations_coiffeurs").select("id")).data).toEqual([]);
    expect((await invite.db.from("rendez_vous").select("id").eq("salon_id", B.salonId)).data).toEqual([]);
    // Et il ne modifie pas la configuration du salon.
    const { data: modif } = await invite.db.from("services").update({ prix: 1 }).eq("id", A.serviceId).select("id");
    expect(modif).toEqual([]);
  });

  it("le lien est à usage unique", async () => {
    const { count } = await admin
      .from("invitations_coiffeurs")
      .select("id", { count: "exact", head: true })
      .eq("coiffeur_id", A.coiffeurId);
    expect(count).toBe(0);
  });

  it("une fiche déjà reliée ne peut pas être reprise", async () => {
    await admin.from("invitations_coiffeurs").insert({ salon_id: A.salonId, coiffeur_id: A.coiffeurId }).throwOnError();
    const { data } = await admin.from("invitations_coiffeurs").select("token").eq("coiffeur_id", A.coiffeurId).single();
    expect((await accepter(intrus, data!.token)).statut).toBe("deja_lie");
    const { data: fiche } = await admin.from("coiffeurs").select("profile_id").eq("id", A.coiffeurId).single();
    expect(fiche?.profile_id).toBe(invite.userId);
  });

  it("un compte n'occupe qu'une fiche par salon", async () => {
    const { data } = await inviter(autreFiche);
    expect((await accepter(invite, data!.token)).statut).toBe("deja_membre");
  });

  it("le coiffeur relié déclare ses indisponibilités, pas celles des autres", async () => {
    const sienne = await invite.db
      .from("indisponibilites")
      .insert({ coiffeur_id: A.coiffeurId, debut: "2030-02-01T08:00:00Z", fin: "2030-02-01T12:00:00Z" });
    expect(sienne.error).toBeNull();
    const autre = await invite.db
      .from("indisponibilites")
      .insert({ coiffeur_id: autreFiche, debut: "2030-02-01T08:00:00Z", fin: "2030-02-01T12:00:00Z" });
    expect(autre.error).not.toBeNull();
  });
});

describe("retrait de l'accès", () => {
  it("le propriétaire retire l'accès : plus rien n'est visible", async () => {
    const { error } = await A.db.from("coiffeurs").update({ profile_id: null }).eq("id", A.coiffeurId);
    expect(error).toBeNull();
    expect((await invite.db.from("rendez_vous").select("id")).data).toEqual([]);
    expect((await invite.db.from("indisponibilites").select("id")).data).toEqual([]);
  });
});
