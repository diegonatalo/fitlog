import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./axe";
import { PASSWORD, createWorkout, signUpByApi, title, uniqueEmail, withDatabase } from "./fixtures";
import { SUBJECTS, emailTo } from "./outbox";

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
  await expectNoA11yViolations(page);
  await page.goto("/app");
  await expect(page).toHaveURL("/entrar");

  const { link } = await emailTo(email, SUBJECTS.confirm);
  await page.goto(link);
  await expect(page).toHaveURL("/confirmar-email");
  await expect(page.getByRole("heading", { level: 1, name: "E-mail confirmado" })).toBeVisible();
  await page.getByRole("link", { name: "Abrir o app" }).click();
  await expect(page).toHaveURL("/app");

  // A conta nova já vem com os treinos de exemplo.
  await page.goto("/app/treinos");
  await expect(page.getByRole("link", { name: /Push/ })).toBeVisible();

  await createWorkout(page, "Treino da Ana", ["Supino reto"]);
  await page.reload();
  await expect(title(page, "Treino da Ana")).toBeVisible();

  await page.goto("/app/ajustes");
  await expect(page.getByRole("main").getByText(email)).toBeVisible();
  await page.getByRole("button", { name: "Sair", exact: true }).click();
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
  const { link } = await emailTo(email, SUBJECTS.existing);
  expect(new URL(link).pathname).toBe("/recuperar-senha");

  // a senha da conta continua a de antes
  await page.goto("/entrar");
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill("outra-senha-123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("E-mail ou senha incorretos.");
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

test("sair de todos os aparelhos encerra as sessões de outros navegadores", async ({ page, browser, baseURL }) => {
  const email = await signUpByApi(page.request, baseURL!);
  // outro aparelho, com a mesma conta
  const other = await browser.newContext({ baseURL });
  const otherPage = await other.newPage();
  await otherPage.goto("/entrar");
  await otherPage.getByRole("textbox", { name: "E-mail" }).fill(email);
  await otherPage.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await otherPage.getByRole("button", { name: "Entrar" }).click();
  await expect(otherPage).toHaveURL("/app");
  const sessions = () =>
    withDatabase(async (db) => {
      const { rows } = await db.query<{ n: number }>(
        `select count(*)::int as n from session where user_id = (select id from "user" where email = $1)`,
        [email],
      );
      return rows[0].n;
    });
  expect(await sessions()).toBe(2);

  await page.goto("/app/ajustes");
  await page.getByRole("button", { name: "Sair de todos os aparelhos" }).click();
  await expect(page).toHaveURL("/");
  expect(await sessions()).toBe(0);
  await other.close();
});

test("o que a pessoa digita antes de a página carregar não se perde", async ({ page }) => {
  // Internet lenta: o HTML chega antes do JavaScript.
  let release = () => {};
  const loaded = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\.js(\?|$)/, async (route) => {
    await loaded;
    await route.continue();
  });

  await page.goto("/cadastro", { waitUntil: "commit" });
  const name = page.getByRole("textbox", { name: "Nome", exact: true });
  const email = page.getByRole("textbox", { name: "E-mail" });
  await name.fill("Ana");
  await email.fill("ana@exemplo.com");
  release();
  // o botão só liga depois que a página carrega
  await expect(page.getByRole("button", { name: "Criar conta" })).toBeEnabled();
  await page.getByLabel("Senha", { exact: true }).fill("senha-forte-1");
  await expect(name).toHaveValue("Ana");
  await expect(email).toHaveValue("ana@exemplo.com");
});
