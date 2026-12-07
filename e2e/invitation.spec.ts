/**
 * F1.5 : le propriétaire invite un coiffeur ; celui-ci crée son compte depuis
 * le lien, accède à son seul planning, puis perd l'accès quand on le lui retire.
 */
import { expect, test } from "@playwright/test";
import { admin, attendreIntrouvable, court, creerRdv, creerSalon, instantSalon, jourSalon, MOT_DE_PASSE, nettoyer, seConnecter, type SalonTest, lienConfirmation } from "./aide";

let salon: SalonTest;
let emailCoiffeur: string;

test.beforeAll(async () => {
  salon = await creerSalon({ coiffeurs: 2 });
  emailCoiffeur = `e2e-invite-${court()}@test.brendly.local`;
});
test.afterAll(async () => {
  await nettoyer([salon]);
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const compte = data.users.find((u) => u.email === emailCoiffeur);
  if (compte) await admin.auth.admin.deleteUser(compte.id);
});

test("invitation, acceptation, accès limité puis retrait", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const [invitee, collegue] = salon.coiffeurs;
  // Rendez-vous d'hier : déjà commencé, la coiffeuse peut le clore (« Terminé », « Absent »).
  const jour = jourSalon(-1);
  await creerRdv(salon, instantSalon(jour, "09:00"), { nom: "Cliente De Invitee", telephone: "+22997000020" });

  // 1. Le propriétaire crée le lien depuis la fiche du coiffeur.
  await seConnecter(page, salon.proprietaire);
  await page.goto(`/dashboard/${salon.salonId}/equipe/${invitee.id}`);
  await page.getByRole("button", { name: "Créer un lien d'invitation" }).click();
  const champLien = page.getByLabel("Lien d'invitation");
  await expect(champLien).toHaveValue(/\/invitation\/[0-9a-f-]{36}$/);
  const chemin = new URL(await champLien.inputValue()).pathname;

  // 2. La personne invitée ouvre le lien, sans compte.
  const contexte = await browser.newContext();
  const coiffeur = await contexte.newPage();
  await coiffeur.goto(chemin);
  await expect(coiffeur.getByRole("heading", { name: `Rejoindre l'équipe de ${salon.nom}` })).toBeVisible();
  await expect(coiffeur.getByText(`Cette invitation est destinée à ${invitee.nom}.`)).toBeVisible();

  // 3. Elle crée son compte et revient automatiquement sur l'invitation.
  await coiffeur.getByRole("link", { name: "Créer mon compte" }).click();
  await coiffeur.getByLabel("Votre nom").fill("Invitée E2E");
  await coiffeur.getByLabel("Adresse email").fill(emailCoiffeur);
  await coiffeur.getByLabel("Mot de passe", { exact: true }).fill(MOT_DE_PASSE);
  await coiffeur.getByRole("checkbox", { name: /conditions d'utilisation/ }).check();
  await coiffeur.getByRole("button", { name: "Créer mon compte" }).click();
  // Adresse confirmée par le lien reçu par email, qui ramène sur l'invitation.
  await expect(coiffeur.getByText(/Consultez votre boîte email/)).toBeVisible();
  await coiffeur.goto(await lienConfirmation(emailCoiffeur));
  await expect(coiffeur).toHaveURL(new RegExp(`${chemin}$`));
  await expect(coiffeur.getByText("Vous êtes connecté en tant que Invitée E2E.")).toBeVisible();

  // 4. Elle accepte : direction son planning.
  await coiffeur.getByRole("button", { name: "Accepter l'invitation" }).click();
  await expect(coiffeur).toHaveURL(new RegExp(`/dashboard/${salon.salonId}/agenda`));
  await expect(coiffeur.getByRole("heading", { name: "Mon planning" })).toBeVisible();
  await coiffeur.getByRole("button", { name: "Ouvrir le menu" }).click();
  const onglets = coiffeur.getByRole("navigation", { name: "Sections du salon" }).getByRole("link");
  await expect(onglets).toHaveText(["Mon planning", "Mes indisponibilités"]);

  // Son rendez-vous, rien d'autre (pas de création, pas de filtre par collègue).
  await coiffeur.goto(`/dashboard/${salon.salonId}/agenda?date=${jour}&coiffeur=${collegue.id}`);
  await expect(coiffeur.getByRole("link", { name: /Cliente De Invitee/ })).toBeVisible();
  await expect(coiffeur.getByRole("link", { name: /Nouveau rendez-vous/ })).toHaveCount(0);
  await expect(coiffeur.getByText(collegue.nom)).toHaveCount(0);

  // Elle peut clore son rendez-vous, mais ni le déplacer ni l'annuler.
  await coiffeur.getByRole("link", { name: /Cliente De Invitee/ }).click();
  await expect(coiffeur.getByRole("button", { name: "Absent" })).toBeVisible();
  await expect(coiffeur.getByRole("heading", { name: "Déplacer" })).toHaveCount(0);
  await expect(coiffeur.getByRole("button", { name: "Annuler le rendez-vous" })).toHaveCount(0);

  // Les pages du propriétaire lui restent fermées.
  for (const section of ["services", "equipe", "abonnement", "notifications", "agenda/nouveau"]) {
    await attendreIntrouvable(coiffeur, `/dashboard/${salon.salonId}/${section}`);
  }

  // 5. Le lien ne sert qu'une fois.
  await coiffeur.goto(chemin);
  await expect(coiffeur.getByText("Ce lien d'invitation n'est pas valide ou a déjà été utilisé.")).toBeVisible();

  // 6. Le propriétaire voit le compte relié, puis retire l'accès.
  await page.reload();
  await expect(page.getByText("Relié au compte")).toBeVisible();
  await expect(page.getByText(emailCoiffeur)).toBeVisible();
  await page.getByRole("button", { name: "Retirer l'accès" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Retirer l'accès" }).click();
  await expect(page.getByRole("button", { name: "Créer un lien d'invitation" })).toBeVisible();

  await attendreIntrouvable(coiffeur, `/dashboard/${salon.salonId}/agenda`);
  await contexte.close();
});
