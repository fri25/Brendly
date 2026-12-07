/** Règles de réservation, suppression des données d'un client, mot de passe oublié. */
import { expect, test } from "@playwright/test";
import { admin, creerRdv, creerSalon, nettoyer, seConnecter, type SalonTest } from "./aide";

let salon: SalonTest;
test.beforeAll(async () => {
  salon = await creerSalon();
});
test.afterAll(async () => nettoyer([salon]));

test("le propriétaire change ses règles de réservation", async ({ page }) => {
  await seConnecter(page, salon.proprietaire, `/dashboard/${salon.salonId}/reservations`);
  await page.getByLabel("Confirmer automatiquement").uncheck();
  await page.getByLabel("Délai minimum avant").fill("");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Indiquez un nombre entier entre 0 et 168.")).toBeVisible();

  await page.getByLabel("Délai minimum avant").fill("5");
  await page.getByLabel("Annulation ou déplacement").fill("12");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Modifications enregistrées.")).toBeVisible();

  const { data } = await admin
    .from("salons")
    .select("confirmation_auto, delai_min_reservation_h, delai_annulation_h")
    .eq("id", salon.salonId)
    .single();
  expect(data).toEqual({ confirmation_auto: false, delai_min_reservation_h: 5, delai_annulation_h: 12 });
});

test("le propriétaire efface les données d'un client", async ({ page }) => {
  const { rdvId } = await creerRdv(salon, new Date(Date.now() - 48 * 3600_000));
  await seConnecter(page, salon.proprietaire, `/dashboard/${salon.salonId}/clients`);
  await page.getByLabel("Nom ou téléphone").fill("97 00 00");
  await page.getByRole("button", { name: "Chercher" }).click();
  await expect(page).toHaveURL(/q=/);
  await page.getByRole("link", { name: /Awa Test/ }).click();
  await page.getByRole("button", { name: "Supprimer les données de ce client" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Supprimer les données de ce client" }).click();
  await expect(page.getByText("Aucun client trouvé.")).toBeVisible();

  await page.goto(`/dashboard/${salon.salonId}/agenda/${rdvId}`);
  await expect(page.getByText("Client supprimé")).toBeVisible();
});

test("un lien de mot de passe oublié permet d'en choisir un nouveau", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByRole("link", { name: "Mot de passe oublié ?" }).click();
  await expect(page.getByRole("heading", { name: "Mot de passe oublié" })).toBeVisible();
  await page.getByLabel("Adresse email").fill(salon.proprietaire.email);
  await page.getByRole("button", { name: "Recevoir le lien" }).click();
  // Gmail est neutralisé dans les tests : l'application doit le dire.
  await expect(page.getByText("L'envoi d'emails n'est pas disponible")).toBeVisible();

  const { data } = await admin.auth.admin.generateLink({ type: "recovery", email: salon.proprietaire.email });
  await page.goto(`/mot-de-passe/nouveau?jeton=${data.properties!.hashed_token}`);
  await page.getByLabel("Nouveau mot de passe").fill("tout-nouveau-789");
  await page.getByLabel("Répétez le mot de passe").fill("different-789");
  await page.getByRole("button", { name: "Enregistrer le mot de passe" }).click();
  await expect(page.getByText("Les deux mots de passe sont différents.")).toBeVisible();

  await page.getByLabel("Nouveau mot de passe").fill("tout-nouveau-789");
  await page.getByLabel("Répétez le mot de passe").fill("tout-nouveau-789");
  await page.getByRole("button", { name: "Enregistrer le mot de passe" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
});
