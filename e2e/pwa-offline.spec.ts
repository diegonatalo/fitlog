import type { Page } from "@playwright/test";
import { APP_CACHE_NAME } from "@/lib/storage";
import { expect, test, title } from "./fixtures";

// Sem sinal na academia, o app ainda abre: o service worker (public/sw.js) guarda as telas do app.

/** Espera o service worker controlar a página (ele só é registrado no build de produção). */
const controlled = async (page: Page) => {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
};

/** Os caminhos guardados no cache das telas do app. */
const appCache = (page: Page) =>
  page.evaluate(async (name) => {
    if (!(await caches.has(name))) return null;
    const cache = await caches.open(name);
    return (await cache.keys()).map((request) => new URL(request.url).pathname + new URL(request.url).search);
  }, APP_CACHE_NAME);

test("depois da primeira visita, o app abre sem sinal", async ({ page, context }) => {
  await page.goto("/app");
  await controlled(page);
  // a visita controlada pelo service worker guarda as telas
  await page.reload();
  await expect(title(page, "Hoje")).toBeVisible();
  await page.goto("/app/biblioteca");
  await expect(title(page, "Biblioteca")).toBeVisible();
  await expect.poll(() => appCache(page)).toEqual(expect.arrayContaining(["/app", "/app/biblioteca"]));

  // só telas do app: nada da API, dos payloads ?_rsc nem de links com ?token=
  const kept = (await appCache(page)) ?? [];
  expect(kept.every((path) => /^\/app(\/[^?]*)?$/.test(path))).toBe(true);

  await context.setOffline(true);
  await page.goto("/app");
  await expect(title(page, "Hoje")).toBeVisible();
  await page.goto("/app/biblioteca");
  await expect(title(page, "Biblioteca")).toBeVisible();
  await context.setOffline(false);
});

test("sair da conta apaga as telas do app guardadas no aparelho", async ({ page }) => {
  await page.goto("/app");
  await controlled(page);
  await page.goto("/app/ajustes");
  await expect(title(page, "Ajustes")).toBeVisible();
  await expect.poll(() => appCache(page)).toEqual(expect.arrayContaining(["/app/ajustes"]));

  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await expect(page).toHaveURL("/");
  expect(await appCache(page)).toBeNull();
});
