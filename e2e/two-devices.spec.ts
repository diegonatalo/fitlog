import type { Browser, Page } from "@playwright/test";
import { REFRESH_EVERY_MS } from "@/lib/account-data";
import { createWorkout, expect, saved, test, title } from "./fixtures";

// A mesma conta em dois aparelhos: o segundo abriu a tela antes de o primeiro salvar.

const NAME = "Treino dos dois aparelhos";

const secondDevice = async (page: Page, browser: Browser, baseURL: string, url = page.url()) => {
  const context = await browser.newContext({
    baseURL,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    storageState: await page.context().storageState(),
  });
  const other = await context.newPage();
  await other.goto(url);
  return { context, other };
};

/** Corta as Server Actions só desta página, como uma queda de sinal. */
const goOffline = (page: Page) =>
  page.route("**/*", (route) =>
    route.request().method() === "POST" && route.request().headers()["next-action"] ? route.abort() : route.continue(),
  );

const warning = (page: Page) => page.getByRole("alert").filter({ hasText: "mudou em outro aparelho" });

const editWorkout = async (page: Page) => {
  await page.getByRole("link", { name: "Editar treino", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Nome do treino" })).toHaveValue(NAME);
};

const addExercise = async (page: Page, exercise: string) => {
  await page.getByRole("textbox", { name: "Buscar exercício" }).fill(exercise);
  await page.getByRole("button", { name: new RegExp(exercise), pressed: false }).first().click();
};

const saveWorkout = async (page: Page) => {
  await page.getByRole("button", { name: "Salvar treino" }).click();
  await expect(page.getByRole("link", { name: "Editar treino", exact: true })).toBeVisible();
};

test("mudar os exercícios numa tela desatualizada mantém o nome que o outro salvou", async ({ page, browser, baseURL }) => {
  await createWorkout(page, NAME, ["Supino reto"]);
  const { context, other } = await secondDevice(page, browser, baseURL!);
  await editWorkout(other);

  await editWorkout(page);
  await page.getByRole("textbox", { name: "Nome do treino" }).fill("Nome novo");
  await saveWorkout(page);
  await saved(page);

  await addExercise(other, "Agachamento");
  await saveWorkout(other);
  await saved(other);

  await page.reload();
  await expect(title(page, "Nome novo")).toBeVisible();
  await expect(page.getByRole("main").getByText(/Agachamento/).first()).toBeVisible();
  await context.close();
});

test("o mesmo campo mudado nos dois avisa em vez de sobrescrever", async ({ page, browser, baseURL }) => {
  await createWorkout(page, NAME, ["Supino reto"]);
  const { context, other } = await secondDevice(page, browser, baseURL!);
  await editWorkout(other);

  await editWorkout(page);
  await page.getByRole("textbox", { name: "Nome do treino" }).fill("Nome do primeiro");
  await saveWorkout(page);
  await saved(page);

  await other.getByRole("textbox", { name: "Nome do treino" }).fill("Nome do segundo");
  await saveWorkout(other);
  await expect(warning(other)).toBeVisible();

  await page.reload();
  await expect(title(page, "Nome do primeiro")).toBeVisible();
  await context.close();
});

test("treino apagado num aparelho não volta pelo outro", async ({ page, browser, baseURL }) => {
  await createWorkout(page, NAME, ["Supino reto"]);
  const { context, other } = await secondDevice(page, browser, baseURL!);
  await editWorkout(other);

  await page.getByRole("button", { name: "Excluir treino" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: /Excluir|Apagar/ }).click();
  await saved(page);

  await addExercise(other, "Agachamento");
  await saveWorkout(other);
  await expect(warning(other)).toBeVisible();

  await page.goto("/app/treinos");
  await expect(title(page, "Treinos")).toBeVisible();
  await expect(page.getByText(NAME)).toHaveCount(0);
  await context.close();
});

test("cada aparelho planeja um dia e os dois ficam", async ({ page, browser, baseURL }) => {
  await page.goto("/app/agenda");
  await expect(page.getByRole("region", { name: "Calendário" })).toBeVisible();
  const { context, other } = await secondDevice(page, browser, baseURL!);
  await expect(other.getByRole("region", { name: "Calendário" })).toBeVisible();

  // as células do mês começam com o dia da semana
  const days = (device: Page) =>
    device
      .getByRole("region", { name: "Calendário" })
      .getByRole("button", { name: /^(domingo|segunda|terça|quarta|quinta|sexta|sábado)/i });
  const rest = async (device: Page, index: number) => {
    await days(device).nth(index).click();
    await device.getByRole("radio", { name: /Descanso/ }).click();
    await device.getByRole("button", { name: "Salvar dia" }).click();
    await saved(device);
  };

  await rest(page, 9);
  await rest(other, 10);

  await page.reload();
  await expect(days(page).nth(9)).toHaveAccessibleName(/Descanso/i);
  await expect(days(page).nth(10)).toHaveAccessibleName(/Descanso/i);
  await context.close();
});

test("editar a série numa tela desatualizada mantém a carga que o outro salvou", async ({ page, browser, baseURL }) => {
  await createWorkout(page, NAME, ["Supino reto"]);
  await page.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await page.getByRole("spinbutton", { name: "Peso (kg)" }).fill("60");
  await page.getByRole("spinbutton", { name: "Repetições" }).fill("10");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await saved(page);

  const { context, other } = await secondDevice(page, browser, baseURL!);
  await other.getByRole("button", { name: "Editar série" }).click();

  const dialog = (device: Page) => device.getByRole("dialog", { name: "Editar série" });
  await page.getByRole("button", { name: "Editar série" }).click();
  await dialog(page).getByRole("spinbutton", { name: "Peso (kg)" }).fill("72.5");
  await dialog(page).getByRole("button", { name: "Salvar", exact: true }).click();
  await saved(page);

  await dialog(other).getByRole("spinbutton", { name: "Repetições" }).fill("8");
  await dialog(other).getByRole("button", { name: "Salvar", exact: true }).click();
  await saved(other);

  await page.reload();
  await page.getByRole("button", { name: "Editar série" }).click();
  await expect(dialog(page).getByRole("spinbutton", { name: "Peso (kg)" })).toHaveValue("72.5");
  await expect(dialog(page).getByRole("spinbutton", { name: "Repetições" })).toHaveValue("8");
  await context.close();
});

test("só uma sessão em andamento: a do segundo aparelho é recusada", async ({ page, browser, baseURL }) => {
  await createWorkout(page, NAME, ["Supino reto"]);
  const workoutUrl = page.url();
  const { context, other } = await secondDevice(page, browser, baseURL!);
  await expect(other.getByRole("main").getByRole("button", { name: "Iniciar treino" })).toBeVisible();

  await page.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await expect(page).toHaveURL(/\/sessao\/[^/]+$/);
  await saved(page);
  const sessionUrl = page.url();

  // O segundo aparelho, sem sinal, começa a própria sessão e registra uma série nela.
  await goOffline(other);
  await other.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await expect(other).toHaveURL(/\/sessao\/[^/]+$/);
  await other.getByRole("spinbutton", { name: "Peso (kg)" }).fill("33");
  await other.getByRole("spinbutton", { name: "Repetições" }).fill("11");
  await other.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(other.getByRole("alert").filter({ hasText: "Não foi possível salvar" })).toBeVisible();

  // O sinal volta: a sessão é recusada e sai da tela, e a série fica sem sessão.
  await other.unrouteAll({ behavior: "ignoreErrors" });
  await other.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(other.getByRole("alert").filter({ hasText: "treino em andamento em outro aparelho" })).toBeVisible();
  await expect(other).not.toHaveURL(/\/sessao\//);
  await saved(other);

  // A série está no histórico do exercício, mas não na sessão do primeiro aparelho.
  await page.reload();
  await expect(page.getByText("0 séries registradas")).toBeVisible();
  await page.goto("/app/exercicio/ex-supino-reto");
  await expect(page.getByRole("button", { name: /^Editar registro: 33/ })).toHaveCount(1);

  // recarregado, o segundo aparelho continua a sessão que o primeiro começou
  await other.goto(workoutUrl);
  await other.getByRole("main").getByRole("button", { name: "Continuar treino" }).click();
  await expect(other).toHaveURL(sessionUrl);
  await context.close();
});

test("um término que esperava o sinal no outro aparelho não desfaz a reabertura", async ({ page, browser, baseURL }) => {
  await createWorkout(page, NAME, ["Supino reto"]);
  await page.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await page.getByRole("spinbutton", { name: "Peso (kg)" }).fill("60");
  await page.getByRole("spinbutton", { name: "Repetições" }).fill("10");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await saved(page);
  const sessionUrl = page.url();
  const { context, other } = await secondDevice(page, browser, baseURL!);

  // o segundo aparelho finaliza sem sinal: o término fica na fila dele
  await goOffline(other);
  await other.getByRole("button", { name: "Finalizar treino" }).click();
  await expect(other.getByRole("alert").filter({ hasText: "Não foi possível salvar" })).toBeVisible();

  await page.getByRole("button", { name: "Finalizar treino" }).click();
  await expect(page).toHaveURL(/\/historico\/[^/]+$/);
  await page.getByRole("button", { name: "Reabrir treino" }).click();
  await expect(page).toHaveURL(sessionUrl);
  await saved(page);

  await other.unrouteAll({ behavior: "ignoreErrors" });
  await other.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(warning(other)).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(sessionUrl);
  await expect(page.getByRole("button", { name: "Editar série" })).toHaveCount(1);
  await context.close();
});

test("descartar numa tela desatualizada não apaga o treino terminado em outro aparelho", async ({ page, browser, baseURL }) => {
  await createWorkout(page, NAME, ["Supino reto"]);
  await page.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await expect(page).toHaveURL(/\/sessao\/[^/]+$/);
  await saved(page);
  const { context, other } = await secondDevice(page, browser, baseURL!);
  await expect(other.getByText("0 séries registradas")).toBeVisible();

  await page.getByRole("spinbutton", { name: "Peso (kg)" }).fill("60");
  await page.getByRole("spinbutton", { name: "Repetições" }).fill("10");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await page.getByRole("button", { name: "Finalizar treino" }).click();
  await expect(page).toHaveURL(/\/historico\/[^/]+$/);
  await saved(page);
  const detailUrl = page.url();

  // o segundo aparelho ainda mostra o treino vazio, e oferece descartar
  await other.getByRole("button", { name: "Finalizar treino" }).click();
  await other.getByRole("alertdialog").getByRole("button", { name: "Descartar" }).click();
  await expect(other.getByRole("alert").filter({ hasText: "continua salvo" })).toBeVisible();
  await saved(other);

  // o treino e a série continuam, e pelo histórico dá para excluir
  await page.reload();
  await expect(page.getByText("Série 1")).toBeVisible();
  await other.goto(detailUrl);
  await expect(other.getByText("Série 1")).toBeVisible();
  await other.getByRole("button", { name: "Excluir sessão" }).click();
  await other.getByRole("alertdialog").getByRole("button", { name: "Excluir" }).click();
  await saved(other);
  await expect(other.getByRole("alert").filter({ hasText: "continua salvo" })).toHaveCount(0);
  await page.goto("/app/historico");
  await expect(title(page, "Histórico")).toBeVisible();
  await expect(page.getByRole("main").getByText(NAME)).toHaveCount(0);
  await context.close();
});

test("ao voltar para a tela, aparece o que o outro aparelho mudou", async ({ page, browser, baseURL }) => {
  await createWorkout(page, NAME, ["Supino reto"]);
  const context = await browser.newContext({
    baseURL,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    storageState: await page.context().storageState(),
  });
  const other = await context.newPage();
  await other.clock.install();
  await other.goto("/app/treinos");
  await expect(other.getByRole("main").getByText(NAME)).toBeVisible();

  await editWorkout(page);
  await page.getByRole("textbox", { name: "Nome do treino" }).fill("Nome novo");
  await saveWorkout(page);
  await saved(page);

  await other.clock.fastForward(REFRESH_EVERY_MS);
  await other.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(other.getByRole("main").getByText("Nome novo")).toBeVisible();
  await expect(other.getByRole("main").getByText(NAME)).toHaveCount(0);
  await context.close();
});

test("reabrir com outro treino aberto num segundo aparelho é recusado, e o treino segue terminado", async ({ page, browser, baseURL }) => {
  await createWorkout(page, NAME, ["Supino reto"]);
  const workoutUrl = page.url();
  await page.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await page.getByRole("spinbutton", { name: "Peso (kg)" }).fill("60");
  await page.getByRole("spinbutton", { name: "Repetições" }).fill("10");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await page.getByRole("button", { name: "Finalizar treino" }).click();
  await expect(page).toHaveURL(/\/historico\/[^/]+$/);
  await saved(page);
  const detailUrl = page.url();

  const { context, other } = await secondDevice(page, browser, baseURL!, workoutUrl);
  await other.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await expect(other).toHaveURL(/\/sessao\/[^/]+$/);
  await saved(other);

  await page.getByRole("button", { name: "Reabrir treino" }).click();
  await expect(warning(page)).toBeVisible();
  await expect(page).toHaveURL(detailUrl);

  // recarregada, a tela diz por que não dá para reabrir
  await page.reload();
  await expect(page.getByText(/finalize ou descarte antes/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Reabrir treino" })).toHaveCount(0);
  await context.close();
});

test("a primeira visita em várias abas ao mesmo tempo mostra os treinos de exemplo em todas", async ({ page }) => {
  // A conta acabou de ser criada: nenhuma tela leu os dados ainda.
  const tabs = [page, ...(await Promise.all(Array.from({ length: 5 }, () => page.context().newPage())))];
  await Promise.all(tabs.map((tab) => tab.goto("/app/treinos")));
  for (const tab of tabs) {
    await expect(title(tab, "Treinos")).toBeVisible();
    await expect(tab.getByRole("link", { name: /Push/ })).toBeVisible();
  }
});
