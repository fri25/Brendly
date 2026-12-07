/**
 * Parcours client de bout en bout (cahier §11) :
 *   - un client réserve depuis son téléphone en moins de 2 minutes ;
 *   - deux clients ne peuvent pas prendre le même créneau ;
 *   - le client annule avec son lien ;
 *   - un salon suspendu ne reçoit plus de réservation.
 */
import { expect, test, type Page } from "@playwright/test";
import { admin, attendreIntrouvable, creerRdv, creerSalon, instantSalon, jourSalon, nettoyer, type SalonTest } from "./aide";

/** Jour choisi dans le parcours : J+2, toujours au-delà des délais de réservation et d'annulation. */
const DECALAGE = 2;

/** Mène le parcours jusqu'au formulaire de coordonnées et renvoie l'heure choisie. */
async function allerJusquauxCoordonnees(page: Page, salon: SalonTest, heure?: string) {
  await page.goto(`/${salon.slug}/reserver`);
  await page.getByRole("button", { name: new RegExp(salon.service.nom) }).click();
  await page.getByRole("button", { name: /Sans préférence/ }).click();
  await page.getByRole("radiogroup", { name: "Date" }).getByRole("radio").nth(DECALAGE).click();

  const creneaux = page.getByRole("radiogroup", { name: "Heure" }).getByRole("radio");
  const creneau = heure ? creneaux.filter({ hasText: heure }) : creneaux.first();
  await expect(creneau).toBeVisible();
  const choisie = (await creneau.textContent())!.trim();
  await creneau.click();
  await expect(page.getByRole("heading", { name: /Vos coordonnées/ })).toBeVisible();
  return choisie;
}

async function remplirCoordonnees(page: Page, nom: string, telephone: string) {
  await page.getByLabel("Votre nom").fill(nom);
  await page.getByLabel("Votre numéro de téléphone").fill(telephone);
  await page.getByLabel(/J'accepte de recevoir/).check();
}

test.describe("réservation en ligne", () => {
  let salon: SalonTest;

  test.beforeEach(async () => {
    salon = await creerSalon();
  });
  test.afterEach(async () => {
    await nettoyer([salon]);
  });

  test("un client réserve depuis son téléphone en moins de 2 minutes", async ({ page }) => {
    const depart = Date.now();

    await page.goto(`/${salon.slug}`);
    await expect(page.getByRole("heading", { name: salon.nom, level: 1 })).toBeVisible();
    await page.getByRole("link", { name: /Réserver/ }).first().click();
    await expect(page).toHaveURL(new RegExp(`/${salon.slug}/reserver`));

    const heure = await allerJusquauxCoordonnees(page, salon);
    await remplirCoordonnees(page, "Awa Dossou", "97 11 22 33");
    await page.getByRole("button", { name: "Confirmer la réservation" }).click();

    // Page du rendez-vous (lien client) : nouveau numéro, donc en attente du salon ; à l'heure du salon.
    await expect(page).toHaveURL(new RegExp(`/${salon.slug}/rdv/[0-9a-f-]{36}(\\?nouveau=1)?$`));
    await expect(page.getByText("Votre demande est envoyée. Le salon va la confirmer.")).toBeVisible();
    await expect(page.getByText(new RegExp(`^${heure} –`))).toBeVisible();
    expect(Date.now() - depart).toBeLessThan(120_000);

    // Enregistré en base, au bon instant, avec le numéro normalisé (+229) et le consentement.
    const { data } = await admin
      .from("rendez_vous")
      .select("debut, statut, origine, clients(nom, telephone, consentement_sms)")
      .eq("salon_id", salon.salonId);
    expect(data).toHaveLength(1);
    expect(new Date(data![0].debut as string).getTime()).toBe(instantSalon(jourSalon(DECALAGE), heure).getTime());
    expect(data![0]).toMatchObject({
      statut: "en_attente", // nouveau numéro : à confirmer par le salon
      origine: "en_ligne",
      clients: { nom: "Awa Dossou", telephone: "+22997112233", consentement_sms: true },
    });
  });

  test("deux clients ne peuvent pas prendre le même créneau", async ({ browser }) => {
    const [a, b] = await Promise.all([browser.newContext(), browser.newContext()]);
    const [pageA, pageB] = await Promise.all([a.newPage(), b.newPage()]);

    // Les deux voient le même créneau libre et remplissent leurs coordonnées…
    const heure = await allerJusquauxCoordonnees(pageA, salon);
    await allerJusquauxCoordonnees(pageB, salon, heure);
    await remplirCoordonnees(pageA, "Cliente A", "97 00 00 01");
    await remplirCoordonnees(pageB, "Cliente B", "97 00 00 02");

    // … A confirme la première.
    await pageA.getByRole("button", { name: "Confirmer la réservation" }).click();
    await expect(pageA.getByText("Votre demande est envoyée. Le salon va la confirmer.")).toBeVisible();

    // B est renvoyée au choix de l'heure, SUR LE MÊME JOUR, avec une liste à jour
    // où ce créneau a disparu. Selon le moment, c'est la vérification du serveur
    // (« n'est plus disponible ») ou la contrainte en base (« vient d'être pris ») qui l'arrête.
    await pageB.getByRole("button", { name: "Confirmer la réservation" }).click();
    await expect(pageB.getByText(/Ce créneau (n'est plus disponible|vient d'être pris)\. Choisissez-en un autre\./)).toBeVisible();
    await expect(pageB.getByRole("radiogroup", { name: "Date" }).getByRole("radio").nth(DECALAGE)).toHaveAttribute(
      "aria-checked",
      "true",
    );
    const creneauxB = pageB.getByRole("radiogroup", { name: "Heure" }).getByRole("radio");
    await expect(creneauxB.first()).toBeVisible();
    await expect(creneauxB.filter({ hasText: new RegExp(`^${heure}$`) })).toHaveCount(0);

    const { count } = await admin
      .from("rendez_vous")
      .select("id", { count: "exact", head: true })
      .eq("salon_id", salon.salonId);
    expect(count).toBe(1);
    await Promise.all([a.close(), b.close()]);
  });

  test("le client annule son rendez-vous avec son lien", async ({ page }) => {
    const { rdvId, token } = await creerRdv(salon, instantSalon(jourSalon(DECALAGE), "10:00"));

    await page.goto(`/${salon.slug}/rdv/${token}`);
    // Rendez-vous déjà confirmé, visite ultérieure du lien : la fiche, sans bandeau « confirmé » répété.
    await expect(page.getByRole("heading", { name: salon.service.nom })).toBeVisible();
    await expect(page.getByText("Votre rendez-vous est confirmé.")).toHaveCount(0);
    await page.getByRole("button", { name: "Annuler le rendez-vous" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Annuler le rendez-vous" }).click();

    await expect(page.getByText("Ce rendez-vous est annulé.")).toBeVisible();
    const { data } = await admin.from("rendez_vous").select("statut").eq("id", rdvId).single();
    expect(data?.statut).toBe("annule");
  });

  test("le lien court du SMS ouvre le rendez-vous ou l'avis", async ({ page, request }) => {
    const { rdvId, token } = await creerRdv(salon, instantSalon(jourSalon(DECALAGE), "11:00"));
    const { data } = await admin.from("rendez_vous").select("code_court").eq("id", rdvId).single().throwOnError();
    const code = data!.code_court as string;

    await page.goto(`/r/${code}`);
    await expect(page).toHaveURL(new RegExp(`/${salon.slug}/rdv/${token}$`));
    await expect(page.getByRole("heading", { name: salon.service.nom })).toBeVisible();

    const avis = await request.get(`/a/${code.toUpperCase()}`, { maxRedirects: 0 });
    expect(avis.status()).toBe(307);
    expect(avis.headers()["location"]).toBe(`/${salon.slug}/avis/${token}`);
    expect(avis.headers()["cache-control"]).toContain("no-store");

    await attendreIntrouvable(page, "/r/aaaaaaaaaaaa");
    await attendreIntrouvable(page, "/r/nimportequoi!");
  });

  test("un lien de rendez-vous inventé ne mène nulle part", async ({ page }) => {
    await attendreIntrouvable(page, `/${salon.slug}/rdv/00000000-0000-4000-8000-000000000000`);
  });
});

test("un salon suspendu ne reçoit plus de réservation", async ({ page, request }) => {
  const salon = await creerSalon();
  try {
    // Suspendu avant toute visite (la vitrine n'est donc pas en cache).
    await admin.from("abonnements").update({ statut: "suspendu" }).eq("salon_id", salon.salonId).throwOnError();

    await attendreIntrouvable(page, `/${salon.slug}`);
    await attendreIntrouvable(page, `/${salon.slug}/reserver`);

    // Et l'API refuse, même appelée directement.
    const reponse = await request.post("/api/reservations", {
      data: {
        slug: salon.slug,
        serviceId: salon.service.id,
        modeleId: null,
        coiffeurId: null,
        debut: instantSalon(jourSalon(DECALAGE), "10:00").toISOString(),
        nom: "Client",
        telephone: "97000003",
        consentementSms: false,
      },
    });
    expect(reponse.ok()).toBe(false);
    expect((await reponse.json()).erreur).toBe("Ce salon ne prend pas de réservations en ligne pour le moment.");
    const { count } = await admin.from("rendez_vous").select("id", { count: "exact", head: true }).eq("salon_id", salon.salonId);
    expect(count).toBe(0);
  } finally {
    await nettoyer([salon]);
  }
});
