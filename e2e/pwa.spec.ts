/**
 * Application installable (PWA) : manifests, service worker et page hors ligne.
 */
import { expect, test } from "@playwright/test";
import { creerSalon, nettoyer, type SalonTest } from "./aide";

let salon: SalonTest;
test.beforeAll(async () => {
  salon = await creerSalon();
});
test.afterAll(async () => {
  await nettoyer([salon]);
});

test("l'espace des salons est installable", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#2d026a");

  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: "Brendly", start_url: "/dashboard", display: "standalone" });
  for (const icone of manifest.icons) {
    const reponse = await request.get(icone.src);
    expect(reponse.headers()["content-type"], icone.src).toBe("image/png");
  }
  expect(manifest.icons.some((i: { purpose: string }) => i.purpose === "maskable")).toBe(true);
});

test("la page d'un salon s'installe comme l'appli de ce salon", async ({ page, request }) => {
  await page.goto(`/${salon.slug}`);
  const lien = `/${salon.slug}/manifest.webmanifest`;
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", lien);
  // La barre du navigateur prend la couleur du salon (violet Brendly par défaut).
  await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute("content", "#2D026A");

  const manifest = await (await request.get(lien)).json();
  expect(manifest).toMatchObject({ name: salon.nom, start_url: `/${salon.slug}`, scope: `/${salon.slug}` });
  expect((await request.get("/salon-qui-n-existe-pas/manifest.webmanifest")).status()).toBe(404);
});

test("sans réseau, une page hors ligne remplace l'erreur du navigateur", async ({ page, context }) => {
  await page.goto(`/${salon.slug}`);
  // Le service worker s'installe et prend le contrôle de la page.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  await context.setOffline(true);
  await expect(page.getByRole("status").filter({ hasText: "Pas de connexion internet" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Pas de connexion internet" })).toBeVisible();

  await expect(page.getByRole("button", { name: "Réessayer" })).toBeVisible();

  // Retour du réseau : la page hors ligne recharge d'elle-même la page demandée.
  await context.setOffline(false);
  await expect(page.getByRole("heading", { name: salon.nom, level: 1 })).toBeVisible();
});
