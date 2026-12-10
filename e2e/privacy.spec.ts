import { readFileSync } from "node:fs";
import { test, type Page } from "@playwright/test";
import { expect, saved, signUpByApi, title, withDatabase } from "./fixtures";

// Os direitos da LGPD pela tela: o consentimento dos dados de saúde (art. 11, I), a
// revogação que apaga esses dados, a cópia dos dados e a correção do nome.

const CONSENT = "Autorizo o FitLog a guardar meu peso, idade e sexo e as estimativas do cardio";
const PREFIX = "fitlog:pending-saves:v1";

/** Abre o app numa conta nova e devolve o id e o e-mail dela. */
const openAccount = async (page: Page, baseURL: string) => {
  const email = await signUpByApi(page.request, baseURL);
  await page.goto("/app/ajustes");
  await expect(title(page, "Ajustes")).toBeVisible();
  const id = await withDatabase(async (db) => {
    const { rows } = await db.query<{ id: string }>(`select id from "user" where email = $1`, [email]);
    return rows[0].id;
  });
  return { id, email };
};

type HealthRow = { consent: Date | null; profile: { weightKg: number } | null; cardio: number };

const healthData = (userId: string) =>
  withDatabase(async (db) => {
    const { rows } = await db.query<HealthRow>(
      `select health_consent_at as consent, cardio_profile as profile,
         (select count(*)::int from cardio_sessions where user_id = $1) as cardio
       from user_settings where user_id = $1`,
      [userId],
    );
    return rows[0];
  });

const fillProfile = async (page: Page, weight: string) => {
  await page.getByRole("spinbutton", { name: "Peso (kg)" }).fill(weight);
  await page.getByRole("spinbutton", { name: "Idade (anos)" }).fill("30");
  await page.getByRole("button", { name: "Feminino" }).click();
  await expect(page.getByRole("main").getByRole("status").filter({ hasText: "Perfil salvo" })).toHaveCount(1);
  await saved(page);
};

test("o perfil do cardio só abre com a caixa marcada, e desmarcar apaga os dados de saúde", async ({ page, baseURL }) => {
  const { id } = await openAccount(page, baseURL!);
  const consent = page.getByRole("checkbox", { name: CONSENT });

  await expect(consent).not.toBeChecked();
  await expect(page.getByRole("spinbutton", { name: "Peso (kg)" })).toBeDisabled();

  await consent.check();
  await saved(page);
  expect((await healthData(id)).consent).not.toBeNull();
  await fillProfile(page, "70");

  await page.goto("/app/cardio");
  await page.getByRole("button", { name: "Salvar sessão" }).click();
  await saved(page);
  expect(await healthData(id)).toMatchObject({ profile: { weightKg: 70 }, cardio: 1 });

  await page.goto("/app/ajustes");
  await expect(consent).toBeChecked();
  await expect(page.getByText(/Autorizado em/)).toBeVisible();
  // continua marcada até confirmar: desmarcar abre a confirmação
  await consent.click();
  await page.getByRole("alertdialog", { name: "Retirar a autorização?" }).getByRole("button", { name: "Retirar e apagar" }).click();
  await saved(page);
  expect(await healthData(id)).toEqual({ consent: null, profile: null, cardio: 0 });

  await page.reload();
  await expect(consent).not.toBeChecked();
  await expect(page.getByRole("spinbutton", { name: "Peso (kg)" })).toHaveValue("");
  await page.goto("/app/cardio");
  await expect(page.getByRole("link", { name: "Preencher perfil" })).toBeVisible();
});

test("sem a autorização, o servidor recusa o perfil do cardio", async ({ page, baseURL }) => {
  const { id } = await openAccount(page, baseURL!);
  // uma fila antiga (ou um pedido feito à mão) com o perfil, sem o consentimento
  await page.evaluate(
    ([key, value]) => localStorage.setItem(key, value),
    [
      `${PREFIX}:aba-fechada`,
      JSON.stringify({ owner: id, ops: [{ method: "saveCardioProfile", args: [{ weightKg: 70, age: 30, sex: "male" }] }] }),
    ],
  );
  await page.reload();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("o servidor a recusou");
  await saved(page);
  expect(await healthData(id)).toEqual({ consent: null, profile: null, cardio: 0 });
});

test("baixar meus dados entrega um JSON com a conta e os treinos", async ({ page, baseURL }) => {
  const { email } = await openAccount(page, baseURL!);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Baixar meus dados" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^fitlog-meus-dados-\d{4}-\d{2}-\d{2}\.json$/);
  const data = JSON.parse(readFileSync((await download.path())!, "utf8"));
  expect(data.account).toEqual({ name: "Pessoa de Teste", email });
  // os treinos de exemplo da primeira visita
  expect(data.workouts.length).toBeGreaterThan(0);
  expect(data.healthConsentAt).toBeNull();
});

test("mudar nome corrige o nome da conta", async ({ page, baseURL }) => {
  await openAccount(page, baseURL!);
  await page.getByRole("button", { name: "Mudar nome" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Mudar o nome" });
  await dialog.getByRole("textbox", { name: "Nome" }).fill("Pessoa Renomeada");
  await dialog.getByRole("button", { name: "Salvar nome" }).click();
  await expect(page.getByRole("main").getByText("Pessoa Renomeada", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("main").getByText("Pessoa Renomeada", { exact: true })).toBeVisible();
});
