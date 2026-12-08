import { test as anonymous, type Page } from "@playwright/test";
import { expectNoA11yViolations } from "./axe";
import { createWorkout, expect, test } from "./fixtures";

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
  { path: "/recuperar-senha", heading: "Esqueci minha senha" },
  { path: "/redefinir-senha?token=qualquer", heading: "Senha nova" },
  { path: "/redefinir-senha?error=INVALID_TOKEN", heading: "Senha nova" },
  { path: "/confirmar-email", heading: "E-mail confirmado" },
  { path: "/confirmar-email?error=INVALID_TOKEN", heading: "Link vencido" },
  { path: "/privacidade", heading: /Privacidade/ },
];

const APP = [
  { path: "/app", heading: "Hoje" },
  { path: "/app/treinos", heading: "Treinos" },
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
        await createWorkout(page, "Treino A", ["Supino reto"]);
        await check(page, "Treino A", colorScheme);
      });
    });
  });
}
