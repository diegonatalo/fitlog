import type { Page } from "@playwright/test";
import { APP_CACHE_NAME, KEPT_DATA_PATH } from "@/lib/storage";
import { createWorkout, expect, saved, signUpByApi, test, title, withDatabase } from "./fixtures";

// O sinal cai no meio do treino e a página recarrega: o mesmo treino continua, e o que ficou
// na fila chega ao banco uma vez só. As telas vêm do service worker (public/sw.js), e os dados,
// da cópia guardada com elas (hooks/use-app-data.ts) mais a fila de mudanças não salvas.

/** Abre o app com o service worker já no controle, para a tela do início ficar guardada. */
const keepHome = async (page: Page) => {
  await page.goto("/app");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await page.goto("/app");
  await expect(title(page, "Hoje")).toBeVisible();
};

const logSet = async (page: Page, load: string, reps: string) => {
  await page.getByRole("spinbutton", { name: "Peso (kg)" }).fill(load);
  await page.getByRole("spinbutton", { name: "Repetições" }).fill(reps);
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
};

const setButtons = (page: Page) => page.getByRole("button", { name: /^Editar série/ });

const notSaved = (page: Page) => page.getByRole("alert").filter({ hasText: "Não foi possível salvar" });

/** Os treinos feitos e as séries da conta, como ficaram no servidor. */
const onServer = (email: string) =>
  withDatabase(async (db) => {
    const user = `(select id from "user" where email = $1)`;
    const sessions = await db.query(
      `select id, name, finished_at is not null as finished from workout_sessions where user_id = ${user}`,
      [email],
    );
    const sets = await db.query(
      `select load::float as load, reps, session_id from workout_sets where user_id = ${user} order by created_at`,
      [email],
    );
    return { sessions: sessions.rows, sets: sets.rows };
  });

test("sem sinal no meio do treino, recarregar continua o mesmo treino, e nada se repete no servidor", async ({
  page,
  context,
  baseURL,
}) => {
  const email = await signUpByApi(page.request, baseURL!);
  await keepHome(page);
  await createWorkout(page, "Treino do meio", ["Supino reto"]);
  await page.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await expect(page).toHaveURL(/\/sessao\/[^/]+$/);
  await logSet(page, "60", "10");
  await saved(page);
  const id = page.url().split("/").pop();

  // o começo do treino e a primeira série já estão no servidor; a segunda fica na fila
  await context.setOffline(true);
  await logSet(page, "62.5", "8");
  await expect(notSaved(page)).toBeVisible();
  await page.reload();
  await expect(title(page, "Treino do meio")).toBeVisible();
  await expect(setButtons(page)).toHaveCount(2);

  // pelo início, o treino em andamento é o mesmo, e não dá para começar outro
  await page.goto("/app");
  await expect(title(page, "Hoje")).toBeVisible();
  await page.getByRole("link", { name: /Treino em andamento/ }).click();
  await expect(page).toHaveURL(new RegExp(`/sessao/${id}$`));
  await expect(setButtons(page)).toHaveCount(2);

  await logSet(page, "65", "6");
  await expect(setButtons(page)).toHaveCount(3);
  await page.reload();
  await expect(setButtons(page)).toHaveCount(3);
  await page.getByRole("main").getByRole("button", { name: "Finalizar treino" }).click();
  await expect(page).toHaveURL(new RegExp(`/historico/${id}$`));
  await expect(page.getByText("Série 3")).toBeVisible();

  await context.setOffline(false);
  await saved(page);
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  expect(await onServer(email)).toEqual({
    sessions: [{ id, name: "Treino do meio", finished: true }],
    sets: [
      { load: 60, reps: 10, session_id: id },
      { load: 62.5, reps: 8, session_id: id },
      { load: 65, reps: 6, session_id: id },
    ],
  });

  await page.reload();
  await expect(page.getByText("Série 3")).toBeVisible();
  await expect(page.getByText("Série 4")).toHaveCount(0);
});

test("um treino começado já sem sinal também continua depois de recarregar", async ({ page, context, baseURL }) => {
  const email = await signUpByApi(page.request, baseURL!);
  await keepHome(page);
  await createWorkout(page, "Treino sem sinal", ["Supino reto"]);
  await page.reload();
  await expect(title(page, "Treino sem sinal")).toBeVisible();

  await context.setOffline(true);
  await page.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await expect(page).toHaveURL(/\/sessao\/[^/]+$/);
  const id = page.url().split("/").pop();
  await logSet(page, "40", "12");
  await expect(setButtons(page)).toHaveCount(1);
  await page.reload();
  await expect(title(page, "Treino sem sinal")).toBeVisible();
  await expect(setButtons(page)).toHaveCount(1);

  await context.setOffline(false);
  await saved(page);
  expect(await onServer(email)).toEqual({
    sessions: [{ id, name: "Treino sem sinal", finished: false }],
    sets: [{ load: 40, reps: 12, session_id: id }],
  });
});

test("um treino inteiro sem sinal entra no histórico mesmo com outro em andamento em outro aparelho", async ({
  page,
  context,
  baseURL,
}) => {
  const email = await signUpByApi(page.request, baseURL!);
  await keepHome(page);
  await createWorkout(page, "Treino sem sinal", ["Supino reto"]);
  await page.reload();
  await expect(title(page, "Treino sem sinal")).toBeVisible();

  await context.setOffline(true);
  // enquanto isso, outro aparelho começou um treino
  await withDatabase((db) =>
    db.query(
      `insert into workout_sessions (user_id, id, name, started_at)
       select id, 'outro-aparelho', 'Treino do outro', now() from "user" where email = $1`,
      [email],
    ),
  );
  await page.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await expect(page).toHaveURL(/\/sessao\/[^/]+$/);
  const id = page.url().split("/").pop();
  await logSet(page, "40", "12");
  await expect(setButtons(page)).toHaveCount(1);
  await page.getByRole("main").getByRole("button", { name: "Finalizar treino" }).click();
  await expect(page).toHaveURL(new RegExp(`/historico/${id}$`));

  await context.setOffline(false);
  await saved(page);
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  const { sessions, sets } = await onServer(email);
  expect(sessions).toHaveLength(2);
  expect(sessions).toContainEqual({ id, name: "Treino sem sinal", finished: true });
  expect(sets).toEqual([{ load: 40, reps: 12, session_id: id }]);
});

test("depois de apagar todos os dados, o que é salvo no app não traz a cópia de volta", async ({ page }) => {
  await keepHome(page);
  await createWorkout(page, "Treino apagado", ["Supino reto"]);
  const kept = () =>
    page.evaluate(
      async ([name, path]) => {
        if (!(await caches.has(name))) return null;
        const hit = await (await caches.open(name)).match(path);
        return hit ? await hit.text() : null;
      },
      [APP_CACHE_NAME, KEPT_DATA_PATH],
    );
  await expect.poll(kept).toContain("Treino apagado");

  await page.getByRole("link", { name: "Ajustes" }).first().click();
  await page.getByRole("button", { name: "Apagar todos os dados" }).click();
  await page.getByRole("button", { name: "Apagar tudo" }).click();
  await saved(page);
  await page.getByRole("navigation", { name: "Principal" }).getByRole("button", { name: "Iniciar treino" }).click();
  await expect(page).toHaveURL(/\/sessao\/[^/]+$/);
  await saved(page);
  expect(await kept()).toBeNull();
});
