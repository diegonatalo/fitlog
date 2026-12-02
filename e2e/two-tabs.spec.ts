import type { Page } from "@playwright/test";
import { createWorkout, expect, saved, test } from "./fixtures";

// A mesma conta em duas abas do mesmo navegador: cada aba tem a sua fila de mudanças não salvas.

const PREFIX = "fitlog:pending-saves:v1";
/** De quanto em quanto tempo uma aba procura filas de abas fechadas (ADOPT_EVERY_MS), com folga. */
const ADOPT_WAIT_MS = 7_000;

/** Corta as Server Actions só desta aba, como uma queda de sinal. */
const goOffline = (page: Page) =>
  page.route("**/*", (route) =>
    route.request().method() === "POST" && route.request().headers()["next-action"] ? route.abort() : route.continue(),
  );

/** As filas guardadas no navegador (uma chave por aba). */
const queues = (page: Page) =>
  page.evaluate(
    (prefix) =>
      Object.keys(localStorage)
        .filter((key) => key.startsWith(prefix))
        .map((key) => localStorage.getItem(key) as string),
    PREFIX,
  );

const logSet = async (page: Page, load: string, reps: string) => {
  await page.getByRole("spinbutton", { name: "Peso (kg)" }).fill(load);
  await page.getByRole("spinbutton", { name: "Repetições" }).fill(reps);
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
};

const startSession = async (page: Page, name: string) => {
  await createWorkout(page, name, ["Supino reto"]);
  await page.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await expect(page).toHaveURL(/\/sessao\/[^/]+$/);
  await saved(page);
};

const setButtons = (page: Page) => page.getByRole("button", { name: "Editar série" });

test("uma aba salvando não apaga a fila da outra, que passa para a aba aberta quando a outra fecha", async ({
  page,
  context,
}) => {
  test.setTimeout(60_000);
  await startSession(page, "Treino de duas abas");
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.getByRole("heading", { level: 1 })).toBeVisible();

  await goOffline(page);
  await logSet(page, "61.5", "13");
  await expect(page.getByRole("alert").filter({ hasText: "Não foi possível salvar" })).toBeVisible();
  await expect.poll(async () => (await queues(page)).join()).toContain("61.5");

  // A outra aba, com sinal, salva e esvazia a própria fila sem tocar na da primeira.
  await logSet(other, "50", "10");
  await saved(other);
  expect((await queues(other)).join()).toContain("61.5");

  // Enquanto a primeira aba está aberta, a outra não reenvia a fila dela.
  await other.waitForTimeout(ADOPT_WAIT_MS);
  expect((await queues(other)).join()).toContain("61.5");
  await expect(setButtons(other)).toHaveCount(1);

  // A primeira aba fecha sem ter salvo: a outra adota a fila e salva.
  await page.close({ runBeforeUnload: false });
  await expect(setButtons(other)).toHaveCount(2, { timeout: ADOPT_WAIT_MS * 2 });
  await saved(other);
  await expect.poll(() => queues(other)).toEqual([]);

  await other.reload();
  await expect(setButtons(other)).toHaveCount(2);
  await expect(other.getByRole("main").getByText(/61[.,]5/).first()).toBeVisible();
});

test("a fila adotada de uma aba fechada não traz de volta uma série apagada depois", async ({ page }) => {
  await startSession(page, "Treino sem volta");

  // Uma aba sem sinal guarda o "criar" da série...
  await goOffline(page);
  await logSet(page, "42", "7");
  await expect.poll(async () => (await queues(page)).join()).toContain("42");
  const [orphan] = await queues(page);

  // ...a série chega ao banco e é apagada.
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await saved(page);
  await setButtons(page).click();
  await page.getByRole("button", { name: "Remover série" }).click();
  await expect(setButtons(page)).toHaveCount(0);
  await saved(page);

  // A fila velha, como se fosse de uma aba fechada, é adotada e reenviada: o servidor recusa.
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [`${PREFIX}:aba-fechada`, orphan]);
  await page.reload();
  await expect(page.getByRole("alert").filter({ hasText: "mudou em outro aparelho" })).toBeVisible();
  await expect.poll(() => queues(page)).toEqual([]);

  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(setButtons(page)).toHaveCount(0);
});
