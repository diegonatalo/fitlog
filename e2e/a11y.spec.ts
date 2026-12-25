import { test as anonymous, type Page } from "@playwright/test";
import { expectNoA11yViolations, expectNoHorizontalScroll } from "./axe";
import { PASSWORD, createWorkout, expect, saved, test, uniqueEmail } from "./fixtures";

type Scheme = "light" | "dark";

/** Espera o título da tela e confere o tema antes de rodar o axe. */
const check = async (page: Page, heading: string | RegExp, colorScheme: Scheme, exclude: string[] = []) => {
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  const html = expect(page.locator("html"));
  await (colorScheme === "dark" ? html.toHaveClass(/dark/) : html.not.toHaveClass(/dark/));
  await expectNoA11yViolations(page, { exclude });
};

const PUBLIC = [
  { path: "/", heading: /caderninho/ },
  // O "×10" gigante e translúcido no bloco verde é enfeite (aria-hidden, sem informação):
  // o critério de contraste da WCAG (1.4.3) não vale para decoração.
  { path: "/entrar", heading: "Entrar", exclude: ['[aria-hidden="true"].text-8xl'] },
  { path: "/cadastro", heading: /Criar/ },
  { path: "/privacidade", heading: /Privacidade/ },
];

const APP = [
  { path: "/app", heading: "Hoje" },
  { path: "/app/agenda", heading: "Agenda" },
  { path: "/app/treinos", heading: "Treinos" },
  { path: "/app/biblioteca", heading: "Biblioteca" },
  { path: "/app/cardio", heading: "Cardio" },
  { path: "/app/historico", heading: "Histórico" },
  { path: "/app/progresso", heading: "Progresso" },
  { path: "/app/ajustes", heading: "Ajustes" },
];

// Sem escolha salva, o tema segue o sistema: o colorScheme do navegador escolhe o tema.
for (const colorScheme of ["light", "dark"] as const) {
  const theme = colorScheme === "dark" ? "escuro" : "claro";

  anonymous.describe(`tema ${theme}, sem login`, () => {
    anonymous.use({ colorScheme });
    for (const { path, heading, exclude } of PUBLIC) {
      anonymous(`${path} sem violações de acessibilidade`, async ({ page }) => {
        await page.goto(path);
        await check(page, heading, colorScheme, exclude);
      });
    }
  });

  test.describe(`tema ${theme}, logado`, () => {
    test.use({ colorScheme });
    // Uma conta para todas as telas do app: cada cadastro custa tempo no CI.
    test("telas do app sem violações de acessibilidade", async ({ page }) => {
      for (const { path, heading } of APP) {
        await test.step(path, async () => {
          await page.goto(path);
          await check(page, heading, colorScheme);
        });
      }
      await test.step("treino com exercícios", async () => {
        await createWorkout(page, "Treino A", ["Supino reto", "Agachamento livre"]);
        await check(page, "Treino A", colorScheme);
      });
      await test.step("sessão com uma série salva e o descanso aberto", async () => {
        await startAndSaveSet(page);
        await check(page, "Treino A", colorScheme);
      });
      await test.step("treino livre escolhendo o exercício", async () => {
        await page.getByRole("button", { name: "Finalizar treino" }).click();
        await expect(page).toHaveURL(/\/historico\/[^/]+$/);
        await saved(page);
        await page.goto("/app");
        await page.getByRole("main").getByRole("button", { name: "Treino livre" }).click();
        await expect(page.getByRole("textbox", { name: "Buscar exercício" })).toBeVisible();
        await check(page, "Treino livre", colorScheme);
      });
    });
  });
}

/** Começa o treino aberto e salva uma série de 60 kg × 10 no primeiro exercício. */
const startAndSaveSet = async (page: Page) => {
  await page.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await expect(page).toHaveURL(/\/sessao\/[^/]+$/);
  await page.getByRole("spinbutton", { name: "Peso (kg)" }).fill("60");
  await page.getByRole("spinbutton", { name: "Repetições" }).fill("10");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Editar série 1" })).toBeVisible();
};

/** Uma sessão aberta com duas séries, a segunda mais pesada: um recorde. */
const startWithRecord = async (page: Page) => {
  await createWorkout(page, "Treino A", ["Supino reto"]);
  await startAndSaveSet(page);
  await page.getByRole("spinbutton", { name: "Peso (kg)" }).fill("62.5");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByRole("table", { name: /Séries de/ }).getByText("RECORDE")).toBeVisible();
};

/** Autoriza os dados de saúde, preenche o perfil e salva um cardio. */
const saveCardio = async (page: Page) => {
  await page.goto("/app/ajustes");
  await page.getByRole("checkbox", { name: /Autorizo o FitLog/ }).check();
  await page.getByRole("spinbutton", { name: "Peso (kg)" }).fill("80.5");
  await page.getByRole("spinbutton", { name: "Idade (anos)" }).fill("30");
  await page.getByRole("button", { name: "Masculino" }).click();
  await saved(page);
  await page.goto("/app/cardio");
  await page.getByRole("button", { name: "Salvar sessão" }).click();
  await saved(page);
};

/** As telas com dados: o recorde, o histórico, os gráficos e o cardio só aparecem com eles. */
const FILLED = [
  { path: "/app", heading: "Hoje", shows: "Treino A" },
  { path: "/app/biblioteca", heading: "Biblioteca", shows: "62,5 kg × 10" },
  { path: "/app/exercicio/ex-supino-reto", heading: "Supino reto", shows: "62,5 kg × 10" },
  { path: "/app/progresso", heading: "Progresso", shows: "62,5 kg × 10" },
  { path: "/app/cardio", heading: "Cardio", shows: "80,5 kg · 30 anos · masc." },
  { path: "/app/historico", heading: "Histórico", shows: "Treino A" },
  { path: "/app/historico?tipo=cardio", heading: "Histórico", shows: "30 min · 6 km/h · 5%" },
];

/** Passa pelas telas com dados, da sessão em andamento ao cardio, e roda `run` em cada uma. */
const visitFilled = async (page: Page, run: (heading: string) => Promise<void>) => {
  await test.step("sessão com recorde", async () => {
    await startWithRecord(page);
    await run("Treino A");
  });
  await test.step("resumo da sessão com recorde", async () => {
    await page.getByRole("button", { name: "Finalizar treino" }).click();
    await expect(page.getByRole("list", { name: "Recordes desta sessão" })).toBeVisible();
    await saved(page);
    await run("Treino A");
  });
  await saveCardio(page);
  for (const { path, heading, shows } of FILLED) {
    await test.step(path, async () => {
      await page.goto(path);
      await expect(page.getByRole("main").getByText(shows).filter({ visible: true }).first()).toBeVisible();
      if (path === "/app/cardio") await page.getByText("Ver os valores em tabela").click();
      await run(heading);
    });
  }
};

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`tema ${colorScheme === "dark" ? "escuro" : "claro"}, com dados`, () => {
    test.use({ colorScheme });
    test("telas com recorde, histórico e cardio sem violações de acessibilidade", async ({ page }) => {
      test.slow();
      await visitFilled(page, (heading) => check(page, heading, colorScheme));
    });
  });
}

/** O elemento com o foco aparece na tela, e não atrás de uma barra fixa (WCAG 2.4.11). */
const expectFocusNotCovered = async (page: Page) => {
  const covered = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const box = el.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return !hit || !(el === hit || el.contains(hit) || hit.contains(el));
  });
  expect(covered, "o foco ficou coberto").toBe(false);
};

anonymous.describe("320 px, sem login", () => {
  anonymous.use({ viewport: { width: 320, height: 640 } });
  for (const { path, heading } of PUBLIC) {
    anonymous(`${path} não rola para o lado`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expectNoHorizontalScroll(page);
    });
  }
});

test.describe("320 px, logado", () => {
  test.use({ viewport: { width: 320, height: 640 } });
  test("telas do app não rolam para o lado", async ({ page }) => {
    for (const { path, heading } of APP) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expectNoHorizontalScroll(page);
    }
    await createWorkout(page, "Treino A", ["Supino reto"]);
    await expectNoHorizontalScroll(page);
    await startAndSaveSet(page);
    await expectNoHorizontalScroll(page);
    await page.getByRole("button", { name: "Finalizar treino" }).click();
    await expect(page).toHaveURL(/\/historico\/[^/]+$/);
    await saved(page);
    await page.goto("/app");
    await page.getByRole("main").getByRole("button", { name: "Treino livre" }).click();
    await expect(page.getByRole("textbox", { name: "Buscar exercício" })).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
});

test.describe("320 px, com dados", () => {
  test.use({ viewport: { width: 320, height: 640 } });
  test("telas com recorde, histórico e cardio não rolam para o lado nem têm violações", async ({ page }) => {
    test.slow();
    await visitFilled(page, async (heading) => {
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      // o que só rola em tela estreita (a tabela do cardio) precisa funcionar pelo teclado
      await expectNoA11yViolations(page);
      await expectNoHorizontalScroll(page);
    });
  });
});

test("cada tela tem o próprio título, e a troca pela navegação é anunciada", async ({ page }) => {
  await page.goto("/app");
  await expect(page).toHaveTitle("Hoje | FitLog");
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Treinos" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Treinos" })).toBeVisible();
  await expect(page).toHaveTitle("Treinos | FitLog");
  await expect(page.locator("next-route-announcer")).toContainText("Treinos | FitLog");
  await createWorkout(page, "Treino A", ["Supino reto"]);
  await expect(page).toHaveTitle("Treino A | FitLog");
});

test("sessão: anuncia a série salva e não perde o foco ao remover ou trocar de exercício", async ({ page }) => {
  await createWorkout(page, "Treino A", ["Supino reto", "Agachamento livre"]);
  await startAndSaveSet(page);
  await expect(page.getByRole("main").getByRole("status").filter({ hasText: "Série salva" })).toHaveCount(1);

  // remover a única série leva o foco ao campo de carga
  await page.getByRole("button", { name: "Editar série 1" }).press("Enter");
  await page.getByRole("dialog", { name: "Editar série" }).getByRole("button", { name: "Remover série" }).press("Enter");
  await expect(page.getByRole("spinbutton", { name: "Peso (kg)" })).toBeFocused();

  // abrir outro exercício pela lista leva o foco ao nome dele
  await page.getByRole("button", { name: /Agachamento livre/ }).press("Enter");
  await expect(page.getByRole("heading", { level: 2, name: "Agachamento livre" })).toBeFocused();
});

test("novo treino: reordenar e remover pelo teclado não perde o foco", async ({ page }) => {
  await page.goto("/app/treino/novo");
  for (const exercise of ["Supino reto", "Crucifixo"]) {
    await page.getByRole("textbox", { name: "Buscar exercício" }).fill(exercise);
    await page.getByRole("button", { name: new RegExp(exercise), pressed: false }).first().click();
  }
  const status = page.getByRole("main").getByRole("status");

  // descer até o fim: o botão continua com o foco, indisponível
  const descer = page.getByRole("button", { name: "Descer Supino reto" });
  await descer.press("Enter");
  await expect(descer).toBeFocused();
  await expect(descer).toHaveAttribute("aria-disabled", "true");
  await expect(status).toHaveText("Supino reto: posição 2 de 2");

  // remover leva o foco ao vizinho e, com a lista vazia, à busca
  await page.getByRole("button", { name: "Remover Supino reto" }).press("Enter");
  await expect(page.getByRole("button", { name: "Remover Crucifixo" })).toBeFocused();
  await page.getByRole("button", { name: "Remover Crucifixo" }).press("Enter");
  await expect(page.getByRole("textbox", { name: "Buscar exercício" })).toBeFocused();
});

test.describe("zoom de 200%", () => {
  test.use({ viewport: { width: 640, height: 360 } });
  test("a barra de baixo não cobre os botões da tela inicial", async ({ page }) => {
    await page.goto("/app");
    await expect(page.getByRole("heading", { level: 1, name: "Hoje" })).toBeVisible();
    // pelo teclado, como quem navega com zoom: Tab até cada botão
    for (const [role, name] of [
      ["link", "Planejar na agenda"],
      ["button", "Treino livre"],
    ] as const) {
      const button = page.getByRole("main").getByRole(role, { name });
      for (let i = 0; i < 40 && !(await button.evaluate((el) => el === document.activeElement)); i++) {
        await page.keyboard.press("Tab");
      }
      await expect(button).toBeFocused();
      await expectFocusNotCovered(page);
    }
  });
});

test("perfil do cardio: valor fora da faixa mostra o erro no campo", async ({ page }) => {
  await page.goto("/app/ajustes");
  await page.getByRole("checkbox", { name: /Autorizo o FitLog/ }).check();
  const weight = page.getByRole("spinbutton", { name: "Peso (kg)" });
  await weight.fill("500");
  await weight.blur();
  await expect(weight).toHaveAttribute("aria-invalid", "true");
  await expect(weight).toHaveAccessibleDescription("Use um peso entre 30 e 300 kg.");
  await weight.fill("80");
  await page.getByRole("spinbutton", { name: "Idade (anos)" }).fill("30");
  await page.getByRole("button", { name: "Masculino" }).click();
  await expect(page.getByRole("main").getByRole("status").filter({ hasText: "Perfil salvo" })).toHaveCount(1);
  await saved(page);

  await page.goto("/app/cardio");
  await page.getByText("Ver os valores em tabela").click();
  await expect(page.getByRole("table", { name: /por velocidade e inclinação/ })).toBeVisible();
});

anonymous("entrar com a senha errada deixa o foco no botão", async ({ page }) => {
  await page.goto("/entrar");
  await page.getByRole("textbox", { name: "E-mail" }).fill("ninguem@exemplo.com");
  await page.getByLabel("Senha", { exact: true }).fill("senha-errada-123");
  const submit = page.getByRole("button", { name: "Entrar" });
  await submit.press("Enter");
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await expect(submit).toBeFocused();
});

anonymous("cadastro pela tela leva o foco a \"Confira seu e-mail\"", async ({ page }) => {
  await page.goto("/cadastro");
  await page.getByRole("textbox", { name: "Nome" }).fill("Ana");
  await page.getByRole("textbox", { name: "E-mail" }).fill(uniqueEmail());
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Criar conta" }).press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Confira seu e-mail" })).toBeFocused();
  await expect(page).toHaveTitle(/Confira seu e-mail/);
});
