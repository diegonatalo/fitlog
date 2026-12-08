import { expect, test } from "@playwright/test";
import {
  CONFIRM_SUBJECT,
  PASSWORD,
  createWorkout,
  signUpByApi,
  signUpUnconfirmed,
  title,
  uniqueEmail,
} from "./fixtures";
import { countEmailsTo, emailTo } from "./outbox";

test("sem login, o app manda para entrar e volta para a página pedida depois", async ({ page, baseURL }) => {
  const email = await signUpByApi(page.request, baseURL!);
  await page.context().clearCookies();

  await page.goto("/app/historico");
  await expect(page).toHaveURL("/entrar?de=%2Fapp%2Fhistorico");

  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL("/app/historico");
  await expect(title(page, "Histórico")).toBeVisible();
});

test("cria a conta pela tela, confirma pelo e-mail, e os dados ficam na conta", async ({ page }) => {
  const email = uniqueEmail();
  await page.goto("/cadastro");
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill("Ana");
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Criar conta" }).click();

  // sem confirmar, não entra: a tela pede para abrir o e-mail
  await expect(page.getByRole("heading", { level: 1, name: "Confira seu e-mail" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText(email);
  await page.goto("/app");
  await expect(page).toHaveURL("/entrar");

  const { link } = await emailTo(email, CONFIRM_SUBJECT);
  await page.goto(link);
  await expect(page).toHaveURL("/confirmar-email");
  await expect(page.getByRole("heading", { level: 1, name: "E-mail confirmado" })).toBeVisible();
  await page.getByRole("link", { name: "Abrir o FitLog" }).click();
  await expect(page).toHaveURL("/app");

  // A conta nova já vem com os treinos de exemplo.
  await page.goto("/app/treinos");
  await expect(page.getByRole("link", { name: /Push/ })).toBeVisible();

  await createWorkout(page, "Treino da Ana", ["Supino reto"]);
  await page.reload();
  await expect(title(page, "Treino da Ana")).toBeVisible();

  await page.goto("/app/ajustes");
  await expect(page.getByRole("main").getByText(email)).toBeVisible();
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/app");
  await expect(page).toHaveURL("/entrar");

  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL("/app");
  await page.goto("/app/treinos");
  await expect(page.getByRole("link", { name: /Treino da Ana/ })).toBeVisible();
});

test("senha errada mostra o erro e não entra", async ({ page, baseURL }) => {
  const email = await signUpByApi(page.request, baseURL!);
  await page.context().clearCookies();
  await page.goto("/entrar");
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill("senha-errada-000");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("E-mail ou senha incorretos.");
  await expect(page).toHaveURL("/entrar");
});

test("não cria duas contas com o mesmo e-mail e avisa a dona da conta por e-mail", async ({ page, baseURL }) => {
  const email = await signUpByApi(page.request, baseURL!);
  await page.context().clearCookies();
  await page.goto("/cadastro");
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill("Outra pessoa");
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill("outra-senha-123");
  await page.getByRole("button", { name: "Criar conta" }).click();
  // a tela responde igual a um cadastro novo, para não revelar quem tem conta
  await expect(page.getByRole("heading", { level: 1, name: "Confira seu e-mail" })).toBeVisible();
  const { link } = await emailTo(email, "Você já tem uma conta no FitLog");
  expect(new URL(link).pathname).toBe("/recuperar-senha");

  // a senha da conta continua a de antes
  await page.goto("/entrar");
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill("outra-senha-123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("E-mail ou senha incorretos.");
});

test("entrar sem confirmar o e-mail manda um link novo, e o reenviar também", async ({ page, baseURL }) => {
  const email = await signUpUnconfirmed(page.request, baseURL!);
  await page.goto("/entrar");
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Confira seu e-mail" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("ainda não foi confirmada");
  // um do cadastro e um do login
  await expect.poll(() => countEmailsTo(email)).toBe(2);

  await page.getByRole("button", { name: "Reenviar e-mail" }).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText(/Enviamos outro link/);
  await expect.poll(() => countEmailsTo(email)).toBe(3);

  // o link mais novo confirma e entra
  await page.goto((await emailTo(email, CONFIRM_SUBJECT)).link);
  await page.getByRole("link", { name: "Abrir o FitLog" }).click();
  await expect(page).toHaveURL("/app");
});

test("link de confirmação inventado mostra o aviso e não entra", async ({ page }) => {
  await page.goto("/api/auth/verify-email?token=inventado&callbackURL=%2Fconfirmar-email");
  await expect(page).toHaveURL(/\/confirmar-email\?error=/);
  await expect(page.getByRole("heading", { level: 1, name: "Link vencido" })).toBeVisible();
  await page.goto("/app");
  await expect(page).toHaveURL("/entrar");
});

test("esqueci minha senha: o link do e-mail troca a senha e tira os outros aparelhos", async ({
  browser,
  page,
  baseURL,
}) => {
  // outro aparelho com a conta aberta
  const other = await browser.newContext({ baseURL });
  const otherPage = await other.newPage();
  const email = await signUpByApi(otherPage.request, baseURL!);

  await page.goto("/entrar");
  await page.getByRole("link", { name: "Esqueci minha senha" }).click();
  await expect(page).toHaveURL("/recuperar-senha");
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByRole("button", { name: "Enviar link" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText(email);

  const { link } = await emailTo(email, "Troque sua senha do FitLog");
  await page.goto(link);
  await expect(page).toHaveURL(/\/redefinir-senha\?token=/);
  const NEW = "senha-nova-456789";
  await page.getByLabel("Senha nova", { exact: true }).fill(NEW);
  await page.getByRole("button", { name: "Salvar senha" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Senha alterada");

  // o link só vale uma vez
  await page.goto(link);
  await expect(page).toHaveURL(/\/redefinir-senha\?error=INVALID_TOKEN/);
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Esse link venceu ou já foi usado.");

  // a senha antiga não entra mais; a nova entra
  await page.goto("/entrar");
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("E-mail ou senha incorretos.");
  await page.getByLabel("Senha", { exact: true }).fill(NEW);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL("/app");

  // o outro aparelho saiu (o cache da sessão no cookie dura até 1 minuto)
  await other.clearCookies({ name: /session_data/ });
  await otherPage.goto("/app");
  await expect(otherPage).toHaveURL("/entrar");
  await other.close();
});

test("esqueci minha senha com e-mail sem conta responde igual e não manda nada", async ({ page }) => {
  const email = uniqueEmail();
  await page.goto("/recuperar-senha");
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByRole("button", { name: "Enviar link" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText(email);
  expect(await countEmailsTo(email)).toBe(0);
});

test("uma conta não vê os dados de outra", async ({ browser, baseURL }) => {
  const ana = await browser.newContext({ baseURL });
  const anaPage = await ana.newPage();
  await signUpByApi(anaPage.request, baseURL!);
  await createWorkout(anaPage, "Só da Ana", ["Supino reto"]);

  const bia = await browser.newContext({ baseURL });
  const biaPage = await bia.newPage();
  await signUpByApi(biaPage.request, baseURL!);
  await biaPage.goto("/app/treinos");
  await expect(biaPage.getByRole("link", { name: /Push/ })).toBeVisible();
  await expect(biaPage.getByText("Só da Ana")).toHaveCount(0);

  await ana.close();
  await bia.close();
});

test("excluir a conta apaga tudo e não deixa entrar de novo", async ({ page, baseURL }) => {
  const email = await signUpByApi(page.request, baseURL!);
  await page.goto("/app/ajustes");
  await page.getByRole("button", { name: "Excluir conta" }).click();
  await page.getByRole("alertdialog").getByLabel("Sua senha").fill(PASSWORD);
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir conta" }).click();
  await expect(page).toHaveURL("/");

  await page.goto("/entrar");
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("E-mail ou senha incorretos.");
});

test("excluir a conta com a senha errada não apaga nada", async ({ page, baseURL }) => {
  await signUpByApi(page.request, baseURL!);
  await page.goto("/app/ajustes");
  await page.getByRole("button", { name: "Excluir conta" }).click();
  await page.getByRole("alertdialog").getByLabel("Sua senha").fill("senha-errada-123");
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir conta" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Senha incorreta. A conta não foi excluída.");

  await page.reload();
  await expect(page.getByRole("button", { name: "Excluir conta" })).toBeVisible();
});
