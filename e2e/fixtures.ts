import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { expect, test as base, type APIRequestContext, type Page } from "@playwright/test";
import { Client } from "pg";
import { assertDevDatabase } from "@/lib/dev-database";
import { paths } from "@/lib/paths";
import { SUBJECTS, emailTo } from "./outbox";

export const PASSWORD = "senha-de-teste-123";

/** E-mail único por teste: cada um começa com uma conta nova e vazia. */
export const uniqueEmail = () =>
  `e2e-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}@fitlog.test`;

/** A tela inicial de quem entrou (e2e/account-email.spec.ts). */
export const HOME = paths.home;

/**
 * Cria uma conta pela API do Better Auth, sem confirmar o e-mail (e sem sessão).
 */
export const signUpUnconfirmed = async (request: APIRequestContext, baseURL: string, email = uniqueEmail()) => {
  const response = await request.post("/api/auth/sign-up/email", {
    data: { name: "Pessoa de Teste", email, password: PASSWORD, callbackURL: "/confirmar-email" },
    headers: { origin: baseURL },
  });
  expect(response.ok(), await response.text()).toBe(true);
  return email;
};

/**
 * Cria uma conta pela API e abre o link de confirmação do e-mail, que já entra
 * na conta: o cookie de sessão fica no contexto do navegador do teste.
 */
export const signUpByApi = async (request: APIRequestContext, baseURL: string, email = uniqueEmail()) => {
  await signUpUnconfirmed(request, baseURL, email);
  const { link } = await emailTo(email, SUBJECTS.confirm);
  const confirmed = await request.get(link);
  expect(confirmed.url()).toContain("/confirmar-email");
  expect(confirmed.url()).not.toContain("error=");
  return email;
};

/** Entra pela tela de entrar, sem esperar o resultado (e2e/account-email.spec.ts). */
export const signInByForm = async (page: Page, email: string, password: string) => {
  await page.goto(paths.signIn);
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
};

/**
 * Testes do app: cada um roda com uma conta nova, já logada. Para testar sem
 * login, use o `test` do próprio Playwright.
 */
export const test = base.extend({
  page: async ({ page, baseURL }, provide) => {
    await signUpByApi(page.request, baseURL!);
    await provide(page);
  },
});

export { expect };

/** Espera as mudanças chegarem ao banco (o app salva em segundo plano). */
export const saved = (page: Page) => expect(page.locator("[data-saving]")).toHaveCount(0);

/**
 * Cria um treino pela tela "Novo treino" com exercícios da biblioteca.
 *
 * Campos do app por papel (getByRole), não por rótulo: o Next guarda as telas
 * anteriores escondidas na página, e getByLabel também acha os campos delas.
 */
export const createWorkout = async (page: Page, name: string, exercises: string[]) => {
  await page.goto("/app/treino/novo");
  await page.getByRole("textbox", { name: "Nome do treino" }).fill(name);
  for (const exercise of exercises) {
    await page.getByRole("textbox", { name: "Buscar exercício" }).fill(exercise);
    await page.getByRole("button", { name: new RegExp(exercise), pressed: false }).first().click();
  }
  await page.getByRole("button", { name: "Criar treino" }).click();
  await expect(page).toHaveURL(/\/treino\/[^/]+$/);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await saved(page);
};

export const title = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });

/**
 * Acesso direto ao banco do servidor de teste, para montar situações que pela tela
 * levariam horas. O mesmo banco do `next start`: DATABASE_URL (CI) ou o .env.local.
 */
export const withDatabase = async <T>(run: (db: Client) => Promise<T>) => {
  const env = { ...readLocalEnv(), ...process.env };
  assertDevDatabase(env, ["DATABASE_URL"]);
  const db = new Client({ connectionString: env.DATABASE_URL });
  await db.connect();
  try {
    return await run(db);
  } finally {
    await db.end();
  }
};

const readLocalEnv = (): Record<string, string | undefined> => {
  const file = join(process.cwd(), ".env.local");
  return existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
};
