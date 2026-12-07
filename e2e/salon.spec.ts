/**
 * Côté salon (cahier §11) :
 *   - un propriétaire crée et configure son salon seul, jusqu'à la page publique réservable ;
 *   - il retrouve les réservations dans son agenda et les clôture ;
 *   - il ne peut pas ouvrir le salon d'un autre.
 */
import { expect, test } from "@playwright/test";
import {
  admin,
  attendreIntrouvable,
  court,
  creerRdv,
  creerSalon,
  instantSalon,
  jourSalon,
  lienConfirmation,
  MOT_DE_PASSE,
  nettoyer,
  seConnecter,
  type SalonTest,
} from "./aide";

test("un propriétaire configure son salon sans aide, jusqu'à la page publique", async ({ page }) => {
  test.setTimeout(120_000);
  const id = court();
  const email = `e2e-onboarding-${id}@test.brendly.local`;
  const nomSalon = `Salon Onboarding ${id}`;

  try {
    // 1. Inscription → création du salon.
    await page.goto("/inscription");
    await page.getByLabel("Votre nom").fill("Mariam Propriétaire");
    await page.getByLabel("Adresse email").fill(email);
    await page.getByLabel("Mot de passe", { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole("checkbox", { name: /conditions d'utilisation/ }).check();
    await page.getByRole("button", { name: "Créer mon compte" }).click();

    // Adresse à confirmer avant tout : le lien reçu par email ouvre la session et mène à la création du salon.
    await expect(page.getByText(/Consultez votre boîte email/)).toBeVisible();
    await page.goto(await lienConfirmation(email));
    await expect(page).toHaveURL(/\/dashboard\/salons\/nouveau/);
    await page.getByLabel("Nom du salon").fill(nomSalon);
    await page.getByLabel("Ville").fill("Cotonou");
    await page.getByLabel("Téléphone du salon").fill("01 23 45 67 89");
    await page.getByRole("button", { name: "Créer le salon" }).click();
    await expect(page).toHaveURL(/\/dashboard\/[0-9a-f-]{36}\/services$/);
    const salonId = page.url().match(/dashboard\/([0-9a-f-]{36})/)![1];

    // 2. Un service.
    await page.getByRole("link", { name: /Nouveau service/ }).first().click();
    await page.getByLabel("Nom du service").fill("Coupe homme");
    await page.getByLabel("Heures").selectOption("0");
    await page.getByLabel("Minutes").selectOption("30");
    await page.getByLabel("Prix").fill("2000");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Coupe homme")).toBeVisible();

    // 3. Un coiffeur qui réalise ce service…
    await page.getByRole("button", { name: "Ouvrir le menu" }).click();
    await page.getByRole("link", { name: "Équipe" }).click();
    await page.getByRole("link", { name: /Ajouter un coiffeur/ }).first().click();
    await page.getByLabel("Nom", { exact: true }).fill("Koffi");
    await page.getByLabel("Coupe homme").check();
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();

    // … et ses horaires (une plage chaque jour, 09:00–18:00 par défaut).
    await expect(page.getByRole("heading", { name: "Horaires de la semaine" })).toBeVisible();
    const ajouts = page.getByRole("button", { name: /Ajouter une plage/ });
    await expect(ajouts).toHaveCount(7);
    for (let i = 0; i < 7; i++) await ajouts.nth(i).click();
    await page.getByRole("button", { name: "Enregistrer les horaires" }).click();
    await expect(page.getByText("Horaires enregistrés.")).toBeVisible();

    // … puis les horaires d'ouverture du salon, réclamés par le bandeau (sans eux : « Fermé », aucun créneau).
    const bandeau = page.getByRole("status").filter({ hasText: "ne prend pas encore de réservations" });
    await expect(bandeau).toContainText("pas d'horaires d'ouverture");
    await bandeau.click();
    await expect(page).toHaveURL(new RegExp(`/dashboard/${salonId}/horaires$`));
    await page.getByRole("button", { name: /Ajouter une plage/ }).first().click();
    await page.getByRole("button", { name: "Copier sur tous les jours" }).click();
    await page.getByRole("button", { name: "Enregistrer les horaires" }).click();
    // La page précédente (fiche du coiffeur) reste montée, masquée : on ne regarde que l'écran visible.
    await expect(page.getByText("Horaires enregistrés.").filter({ visible: true })).toBeVisible();
    await expect(bandeau).toHaveCount(0);

    // 4. La page publique est en ligne et propose des créneaux.
    const { data: salon } = await admin.from("salons").select("slug").eq("id", salonId).single();
    await page.goto(`/${salon!.slug}`);
    await expect(page.getByRole("heading", { name: nomSalon, level: 1 })).toBeVisible();
    await expect(page.getByText("Coupe homme").first()).toBeVisible();

    await page.goto(`/${salon!.slug}/reserver`);
    await page.getByRole("button", { name: /Coupe homme/ }).click();
    await page.getByRole("button", { name: /Koffi/ }).click();
    await page.getByRole("radiogroup", { name: "Date" }).getByRole("radio").nth(2).click();
    const creneaux = page.getByRole("radiogroup", { name: "Heure" }).getByRole("radio");
    await expect(creneaux.first()).toHaveText("09:00");
    await expect(creneaux.last()).toHaveText("17:30"); // dernier créneau de 30 min avant 18:00
  } finally {
    const { data: compte } = await admin.from("profiles").select("id, salons(id)").eq("nom", "Mariam Propriétaire");
    for (const c of compte ?? []) {
      for (const s of (c.salons as { id: string }[] | null) ?? []) await admin.from("salons").delete().eq("id", s.id);
      await admin.auth.admin.deleteUser(c.id as string);
    }
  }
});

test.describe("agenda du salon", () => {
  let salon: SalonTest;
  let autre: SalonTest;

  test.beforeAll(async () => {
    [salon, autre] = await Promise.all([creerSalon(), creerSalon()]);
  });
  test.afterAll(async () => {
    await nettoyer([salon, autre]);
  });

  test("« Terminé » n'est proposé qu'une fois le rendez-vous commencé", async ({ page }) => {
    const futur = jourSalon(2);
    const { rdvId: futurId } = await creerRdv(salon, instantSalon(futur, "10:00"), { nom: "Awa Futur", telephone: "+22997000011" });
    await seConnecter(page, salon.proprietaire);
    await page.goto(`/dashboard/${salon.salonId}/agenda/${futurId}`);
    await expect(page.getByRole("button", { name: "Annuler le rendez-vous" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Terminé", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Absent", exact: true })).toHaveCount(0);
  });

  test("le propriétaire voit la réservation et la marque terminée", async ({ page }) => {
    // Rendez-vous d'hier : déjà passé, donc « Terminé » est proposé.
    const jour = jourSalon(-1);
    await creerRdv(salon, instantSalon(jour, "14:00"), { nom: "Fatou Agenda", telephone: "+22997000010" });

    await seConnecter(page, salon.proprietaire);
    await page.goto(`/dashboard/${salon.salonId}/agenda?date=${jour}`);
    const carte = page.getByRole("link", { name: /Fatou Agenda/ });
    await expect(carte).toContainText("14:00");
    await expect(carte).toContainText(salon.service.nom);
    await carte.click();

    await expect(page.getByRole("heading", { name: salon.service.nom })).toBeVisible();
    await page.getByRole("button", { name: "Terminé", exact: true }).click();
    await expect(page.getByRole("button", { name: "Remettre en confirmé" })).toBeVisible();
    await expect(page.getByText("Terminé", { exact: true }).first()).toBeVisible();
  });

  test("rappel WhatsApp en 2 gestes depuis l'agenda, puis rendez-vous marqué « Rappel envoyé »", async ({ page }) => {
    // wa.me intercepté : rien ne part vers WhatsApp pendant les tests.
    await page.context().route("https://wa.me/**", (route) => route.fulfill({ body: "WhatsApp" }));
    const demain = jourSalon(1);
    await creerRdv(salon, instantSalon(demain, "15:00"), { nom: "Rokia Rappel", telephone: "+22997000012" });

    await seConnecter(page, salon.proprietaire);
    await page.goto(`/dashboard/${salon.salonId}/agenda`);
    const encart = page.getByRole("region", { name: /À rappeler/ });
    const ligne = encart.getByRole("listitem").filter({ hasText: "Rokia Rappel" });
    await expect(ligne).toContainText("Demain · 15:00");

    // 1er geste : le bouton ouvre WhatsApp avec le message complet (2e geste : « Envoyer » dans WhatsApp).
    const [whatsapp] = await Promise.all([page.waitForEvent("popup"), ligne.getByRole("link", { name: "WhatsApp" }).click()]);
    const url = new URL(whatsapp.url());
    expect(url.pathname).toBe("/2290197000012");
    const message = url.searchParams.get("text")!;
    expect(message).toContain("Bonjour Rokia, petit rappel");
    expect(message).toContain("rendez-vous demain à 15h00");
    expect(message).toContain(salon.service.nom);
    expect(message).toMatch(/Un empêchement \? http\S+\/r\/[a-z2-9]{12}$/);
    await whatsapp.close();

    // Le rendez-vous est marqué comme rappelé et sort de l'encart.
    await expect(ligne).toHaveCount(0);
    await page.goto(`/dashboard/${salon.salonId}/agenda?date=${demain}`);
    await expect(page.getByRole("link").filter({ hasText: "Rokia Rappel" })).toContainText("Rappel envoyé");
  });

  test("confirmer une demande propose aussitôt de prévenir le client sur WhatsApp", async ({ page }) => {
    await page.context().route("https://wa.me/**", (route) => route.fulfill({ body: "WhatsApp" }));
    const { rdvId } = await creerRdv(salon, instantSalon(jourSalon(3), "11:00"), { nom: "Nafi Attente", telephone: "+22997000013" });
    await admin.from("rendez_vous").update({ statut: "en_attente" }).eq("id", rdvId).throwOnError();

    await seConnecter(page, salon.proprietaire);
    await page.goto(`/dashboard/${salon.salonId}/agenda/${rdvId}`);
    await expect(page.getByRole("link", { name: "Accuser réception sur WhatsApp" })).toBeVisible();
    await page.getByRole("button", { name: "Confirmer", exact: true }).click();

    const prevenir = page.getByRole("link", { name: "Prévenir le client sur WhatsApp" });
    await expect(prevenir).toBeVisible();
    const [whatsapp] = await Promise.all([page.waitForEvent("popup"), prevenir.click()]);
    expect(new URL(whatsapp.url()).searchParams.get("text")).toContain("Bonjour Nafi, votre rendez-vous chez");
    await whatsapp.close();
    // Message parti : la carte disparaît, le journal le garde.
    await expect(prevenir).toHaveCount(0);
    await expect(page.getByText("Ouvert sur WhatsApp")).toBeVisible();
  });

  test("le propriétaire ne peut pas ouvrir le salon d'un autre", async ({ page }) => {
    await seConnecter(page, salon.proprietaire);
    for (const section of ["services", "agenda", "equipe", "abonnement"]) {
      await attendreIntrouvable(page, `/dashboard/${autre.salonId}/${section}`);
    }
    await expect(page.getByText(autre.nom)).toHaveCount(0);
  });
});

test("un salon pas encore réservable le dit au client et explique au propriétaire quoi faire", async ({ page }) => {
  const salon = await creerSalon({ coiffeurs: 0 });
  try {
    // Client : pas de bouton « Réserver » trompeur, mais un message clair et le contact du salon.
    await page.goto(`/${salon.slug}`);
    await expect(page.getByText(/ne prend pas encore de réservations en ligne/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Réserver un rendez-vous" })).toHaveCount(0);
    await page.goto(`/${salon.slug}/reserver`);
    await expect(page.getByText(/ne prend pas encore de réservations en ligne/)).toBeVisible();
    await expect(page.getByRole("link", { name: /Appeler/ })).toHaveAttribute("href", "tel:+22901020304");

    // Propriétaire : le bandeau dit ce qui manque et mène à la bonne page.
    await seConnecter(page, salon.proprietaire);
    await page.goto(`/dashboard/${salon.salonId}/services`);
    const bandeau = page.getByRole("status").filter({ hasText: "ne prend pas encore de réservations" });
    await expect(bandeau).toContainText("Ajoutez au moins un coiffeur actif.");
    await bandeau.click();
    await expect(page).toHaveURL(new RegExp(`/dashboard/${salon.salonId}/equipe/nouveau$`));

    // Il ajoute un coiffeur pour ce service : il reste les horaires.
    await page.getByLabel("Nom", { exact: true }).fill("Koffi");
    await page.getByLabel(salon.service.nom).check();
    // Proposé par défaut : reprendre les horaires du salon. Ici, il préfère les saisir lui-même.
    const reprendre = page.getByLabel("Reprendre les horaires d'ouverture du salon");
    await expect(reprendre).toBeChecked();
    await reprendre.uncheck();
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Horaires de la semaine" })).toBeVisible();
    await expect(bandeau).toContainText("Vos coiffeurs n'ont pas d'horaires");

    // Horaires enregistrés : le bandeau disparaît, le salon est réservable.
    await page.getByRole("button", { name: /Ajouter une plage/ }).first().click();
    await page.getByRole("button", { name: "Enregistrer les horaires" }).click();
    await expect(page.getByText("Horaires enregistrés.")).toBeVisible();
    await expect(bandeau).toHaveCount(0);
  } finally {
    await nettoyer([salon]);
  }
});
