import type { Page } from "@playwright/test";
import { APP_CACHE_NAME } from "@/lib/storage";
import { createWorkout, expect, signUpByApi, signUpUnconfirmed, test, title, uniqueEmail, withDatabase } from "./fixtures";
import { SUBJECTS, emailTo } from "./outbox";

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

/** Abre o app e outra tela com sinal, para as duas ficarem guardadas. */
const keepScreens = async (page: Page) => {
  await page.goto("/app");
  await controlled(page);
  await page.goto("/app");
  await page.goto("/app/biblioteca");
  await expect(title(page, "Biblioteca")).toBeVisible();
  await expect.poll(() => appCache(page)).toEqual(expect.arrayContaining(["/app", "/app/biblioteca"]));
};

test("quando a sessão acaba, abrir o app apaga as telas guardadas", async ({ page, context }) => {
  await keepScreens(page);
  await context.clearCookies();
  await page.goto("/app/biblioteca");
  await expect(page).toHaveURL(/\/entrar\?de=/);
  await expect.poll(() => appCache(page)).toBeNull();
});

test("a sessão encerrada em outro aparelho também apaga as telas guardadas", async ({ page, context, baseURL }) => {
  const email = await signUpByApi(page.request, baseURL!);
  await keepScreens(page);
  // o cookie da sessão continua no navegador; o da cópia dela vence em 1 minuto
  await withDatabase((db) => db.query(`delete from session where user_id = (select id from "user" where email = $1)`, [email]));
  await context.clearCookies({ name: /session_data/ });
  await page.goto("/app");
  await expect(page).toHaveURL(/\/entrar/);
  await expect.poll(() => appCache(page)).toBeNull();
});

test("a conta que entra depois não vê sem sinal as telas da anterior", async ({ page, context, baseURL }) => {
  const other = uniqueEmail();
  await signUpUnconfirmed(page.request, baseURL!, other);
  await createWorkout(page, "Treino da conta A", ["Supino reto"]);
  await keepScreens(page);
  await page.goto("/app/treinos");
  await expect.poll(() => appCache(page)).toContain("/app/treinos");
  await context.setOffline(true);
  await page.goto("/app/treinos");
  expect(await page.content()).toContain("Treino da conta A");
  await context.setOffline(false);

  // o link do e-mail abre a sessão nova com a da conta anterior ainda aberta
  await page.goto((await emailTo(other, SUBJECTS.confirm)).link);
  await expect(page).toHaveURL("/confirmar-email");
  expect(await appCache(page)).toBeNull();

  await page.goto("/app");
  await expect(title(page, "Hoje")).toBeVisible();
  await expect.poll(() => appCache(page)).toEqual(["/app"]);
  await context.setOffline(true);
  // sem a cópia desta tela, abre a do início, com os dados da conta nova
  await page.goto("/app/treinos");
  const content = await page.content();
  expect(content).toContain(other);
  expect(content).not.toContain("Treino da conta A");
  await context.setOffline(false);
});

test("abrir a tela de entrar sem sinal não apaga as telas guardadas", async ({ page, context }) => {
  await keepScreens(page);
  await context.setOffline(true);
  await page.goto("/entrar");
  expect(await appCache(page)).toEqual(expect.arrayContaining(["/app", "/app/biblioteca"]));
  await page.goto("/app/biblioteca");
  await expect(title(page, "Biblioteca")).toBeVisible();
  await context.setOffline(false);
});
