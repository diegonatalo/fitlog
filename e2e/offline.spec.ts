import type { BrowserContext, Page } from "@playwright/test";
import { PASSWORD, createWorkout, expect, saved, signUpByApi, test, withDatabase } from "./fixtures";

// Sem sinal na academia: as mudanças ficam no navegador e chegam ao banco na próxima visita.

/** As filas de mudanças não salvas, uma chave por aba (`fitlog:pending-saves:v1:<aba>`). */
const PREFIX = "fitlog:pending-saves:v1";

/** Corta só as Server Actions (POST com o cabeçalho next-action), como uma queda de sinal. */
const goOffline = (context: BrowserContext) =>
  context.route("**/*", (route) =>
    route.request().method() === "POST" && route.request().headers()["next-action"] ? route.abort() : route.continue(),
  );

/** O que está guardado nas filas, ou `null` se não há nenhuma. */
const stored = (page: Page) =>
  page.evaluate((prefix) => {
    const values = Object.keys(localStorage)
      .filter((key) => key.startsWith(prefix))
      .map((key) => localStorage.getItem(key));
    return values.length > 0 ? values.join() : null;
  }, PREFIX);

const logSet = async (page: Page, load: string, reps: string) => {
  await page.getByRole("spinbutton", { name: "Peso (kg)" }).fill(load);
  await page.getByRole("spinbutton", { name: "Repetições" }).fill(reps);
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
};

test("sem sinal, a série fica no navegador e é salva na próxima visita", async ({ page, context }) => {
  await createWorkout(page, "Treino sem sinal", ["Supino reto"]);
  await page.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await expect(page).toHaveURL(/\/sessao\/[^/]+$/);
  await saved(page);
  const sessionUrl = page.url();

  await goOffline(context);
  await logSet(page, "61.5", "13");
  await expect(page.getByRole("alert").filter({ hasText: "Não foi possível salvar" })).toBeVisible();
  await expect.poll(() => stored(page)).toContain("61.5");

  // Fecha a aba sem salvar (o aviso de sair da página seguraria uma pessoa de verdade).
  await page.close({ runBeforeUnload: false });
  await context.unrouteAll({ behavior: "ignoreErrors" });

  const next = await context.newPage();
  await next.goto(sessionUrl);
  await expect(next.getByRole("button", { name: "Editar série" })).toHaveCount(1);
  await saved(next);
  await expect.poll(() => stored(next)).toBeNull();

  // Agora vem do banco.
  await next.reload();
  await expect(next.getByRole("button", { name: "Editar série" })).toHaveCount(1);
  await expect(next.getByRole("main").getByText(/61[.,]5/).first()).toBeVisible();
});

test("sair da conta apaga do navegador o que não foi salvo", async ({ page, context }) => {
  await createWorkout(page, "Treino para sair", ["Supino reto"]);
  await page.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await expect(page).toHaveURL(/\/sessao\/[^/]+$/);
  await saved(page);

  await goOffline(context);
  await logSet(page, "42", "7");
  await expect.poll(() => stored(page)).toContain("42");
  await page.close({ runBeforeUnload: false });

  // Ainda sem sinal: a fila volta da visita anterior e continua guardada.
  const next = await context.newPage();
  await next.goto("/app/ajustes");
  await expect.poll(() => stored(next)).toContain("42");
  const leave = next.getByRole("button", { name: "Sair", exact: true });
  await leave.click();
  const dialog = next.getByRole("alertdialog", { name: "Sair sem salvar?" });
  await expect(dialog).toContainText("1 mudança ainda não foi salva");
  await dialog.getByRole("button", { name: "Continuar na conta" }).click();
  expect(await stored(next)).toContain("42");

  await leave.click();
  await dialog.getByRole("button", { name: "Sair e perder" }).click();
  await expect(next).toHaveURL("/");
  expect(await stored(next)).toBeNull();
});

test("com sinal, sair envia antes o que ainda não foi salvo", async ({ page, context }) => {
  await createWorkout(page, "Treino para sair", ["Supino reto"]);
  await page.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await expect(page).toHaveURL(/\/sessao\/[^/]+$/);
  await saved(page);
  await goOffline(context);
  await logSet(page, "42", "7");
  await expect(page.getByRole("alert").filter({ hasText: "Não foi possível salvar" })).toBeVisible();
  await page.getByRole("link", { name: "Ajustes" }).first().click();

  await context.unrouteAll({ behavior: "ignoreErrors" });
  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  expect(await stored(page)).toBeNull();
});

test("com a sessão expirada, entrar de novo pelo aviso envia o que ficou guardado", async ({ page, context, baseURL }) => {
  const email = await signUpByApi(page.request, baseURL!);
  await createWorkout(page, "Treino expirado", ["Supino reto"]);
  await page.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await expect(page).toHaveURL(/\/sessao\/[^/]+$/);
  await saved(page);
  const sessionPath = new URL(page.url()).pathname;

  await context.clearCookies();
  await logSet(page, "42", "7");
  const notice = page.getByRole("alert").filter({ hasText: "não está mais na sua conta" });
  await notice.getByRole("link", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/entrar\?de=/);
  expect(await stored(page)).toContain("42");
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page).toHaveURL(sessionPath);
  await expect(page.getByRole("button", { name: "Editar série" })).toHaveCount(1);
  await saved(page);
  await expect.poll(() => stored(page)).toBeNull();
});

test("com a sessão encerrada em outro aparelho, a tela fica aberta e a mudança espera na fila", async ({
  page,
  context,
  baseURL,
}) => {
  const email = await signUpByApi(page.request, baseURL!);
  await createWorkout(page, "Treino encerrado", ["Supino reto"]);
  await page.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await expect(page).toHaveURL(/\/sessao\/[^/]+$/);
  await saved(page);
  const sessionPath = new URL(page.url()).pathname;

  // o cookie da sessão continua no navegador; o da cópia dela vence em 1 minuto
  await withDatabase((db) => db.query(`delete from session where user_id = (select id from "user" where email = $1)`, [email]));
  await context.clearCookies({ name: /session_data/ });
  await logSet(page, "42", "7");
  const notice = page.getByRole("alert").filter({ hasText: "não está mais na sua conta" });
  await expect(notice).toBeVisible();
  await expect(page).toHaveURL(sessionPath);
  await expect(page.getByRole("button", { name: "Editar série" })).toHaveCount(1);
  expect(await stored(page)).toContain("42");

  // o cookie velho não prende ninguém entre o app e a tela de entrar
  await notice.getByRole("link", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/entrar\?de=/);
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(sessionPath);
  await saved(page);
  await expect.poll(() => stored(page)).toBeNull();
});
