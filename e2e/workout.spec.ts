import { createWorkout, expect, saved, test, title } from "./fixtures";

test("monta um treino, registra uma série e salva no histórico", async ({ page }) => {
  await createWorkout(page, "Treino A", ["Supino reto"]);

  await page.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await expect(page).toHaveURL(/\/sessao\/[^/]+$/);

  await page.getByRole("spinbutton", { name: "Peso (kg)" }).fill("60");
  await page.getByRole("spinbutton", { name: "Repetições" }).fill("10");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Editar série" })).toHaveCount(1);

  await page.getByRole("button", { name: "Finalizar treino" }).click();
  await expect(page).toHaveURL(/\/historico\/[^/]+$/);
  await expect(title(page, "Treino A")).toBeVisible();
  await saved(page);

  // Depois de recarregar, a sessão continua no histórico.
  await page.goto("/app/historico");
  await page.reload();
  await expect(page.getByText("Treino A").first()).toBeVisible();
});

test("o treino em andamento sobrevive a recarregar a página", async ({ page }) => {
  await createWorkout(page, "Treino B", ["Supino reto"]);
  await page.getByRole("main").getByRole("button", { name: "Iniciar treino" }).click();
  await page.getByRole("spinbutton", { name: "Peso (kg)" }).fill("40");
  await page.getByRole("spinbutton", { name: "Repetições" }).fill("12");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await saved(page);

  await page.reload();
  await expect(page.getByRole("main").getByText("Ao vivo")).toBeVisible();
  await expect(page.getByRole("button", { name: "Editar série" })).toHaveCount(1);
  // o descanso também continua, e pulado não volta
  const rest = page.getByRole("timer", { name: "Descanso" });
  await expect(rest).toContainText("Descansando");
  await rest.getByRole("button", { name: "Pular" }).click();
  await expect(rest).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Editar série" })).toHaveCount(1);
  await expect(rest).toHaveCount(0);
});

test("o treino livre registra séries de exercícios escolhidos na hora", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("main").getByRole("button", { name: "Treino livre" }).click();
  await expect(page).toHaveURL(/\/sessao\/[^/]+$/);

  await page.getByRole("textbox", { name: "Buscar exercício" }).fill("Supino reto");
  await page.getByRole("button", { name: /Supino reto/ }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Supino reto" })).toBeFocused();
  await page.getByRole("spinbutton", { name: "Peso (kg)" }).fill("60");
  await page.getByRole("spinbutton", { name: "Repetições" }).fill("10");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();

  await page.getByRole("button", { name: "Adicionar exercício" }).click();
  await expect(page.getByRole("textbox", { name: "Buscar exercício" })).toBeFocused();
  await page.getByRole("textbox", { name: "Buscar exercício" }).fill("Prancha");
  await page.getByRole("button", { name: /Prancha/ }).click();
  await expect(page.getByRole("columnheader", { name: "MIN" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "REPS" })).toHaveCount(0);
  await page.getByRole("spinbutton", { name: "Minutos" }).fill("2");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await saved(page);

  // recarregar mantém os dois exercícios, e o treino vai para o histórico com eles
  await page.reload();
  await expect(page.getByRole("heading", { level: 2, name: "Prancha" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Feitos" }).getByRole("button", { name: /Supino reto/ })).toBeVisible();
  await page.getByRole("button", { name: "Finalizar treino" }).click();
  await expect(page).toHaveURL(/\/historico\/[^/]+$/);
  await expect(page.getByText("60 kg × 10").first()).toBeVisible();
  await expect(page.getByText("2 min").first()).toBeVisible();
});

test("a observação do treino junta as teclas num salvamento e não se perde ao recarregar", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("main").getByRole("button", { name: "Treino livre" }).click();
  await saved(page);
  let saves = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && request.headers()["next-action"]) saves += 1;
  });
  const note = page.getByRole("textbox", { name: /Observações do treino/ });
  await note.pressSequentially("Pesado hoje, ombro cansado");
  await saved(page);
  expect(saves).toBeGreaterThan(0);
  expect(saves).toBeLessThan(4);

  // recarregar no meio da digitação: o texto vai para a fila guardada no navegador
  await note.pressSequentially(". Menos carga");
  await page.reload();
  await expect(note).toHaveValue("Pesado hoje, ombro cansado. Menos carga");
  await saved(page);
  await page.reload();
  await expect(note).toHaveValue("Pesado hoje, ombro cansado. Menos carga");
});

test("desligar o repetir limpa as próximas semanas na hora", async ({ page }) => {
  await page.goto("/app/agenda");
  // as células do mês começam com o dia da semana
  const days = page
    .getByRole("region", { name: "Calendário" })
    .getByRole("button", { name: /^(domingo|segunda|terça|quarta|quinta|sexta|sábado)/i });
  await days.nth(2).click();
  await page.getByRole("radio", { name: /Descanso/ }).click();
  await page.getByRole("switch", { name: /Repetir/ }).press("Space");
  await page.getByRole("button", { name: "Salvar dia" }).click();
  await expect(days.nth(9)).toHaveAccessibleName(/Descanso/);

  await days.nth(2).click();
  await page.getByRole("switch", { name: /Repetir/ }).press("Space");
  await page.getByRole("button", { name: "Salvar dia" }).click();
  await expect(days.nth(9)).not.toHaveAccessibleName(/Descanso/);
  await expect(days.nth(2)).toHaveAccessibleName(/Descanso/);
  await saved(page);

  await page.reload();
  await expect(days.nth(2)).toHaveAccessibleName(/Descanso/);
  await expect(days.nth(9)).not.toHaveAccessibleName(/Descanso/);
});

test("o treino que está sendo montado volta ao recarregar, e salvar limpa o rascunho", async ({ page }) => {
  await page.goto("/app/treino/novo");
  const name = page.getByRole("textbox", { name: "Nome do treino" });
  await name.fill("Treino C");
  await page.getByRole("textbox", { name: "Buscar exercício" }).fill("triceps corda");
  await page.getByRole("button", { name: /Tríceps corda/, pressed: false }).click();

  await page.reload();
  await expect(name).toHaveValue("Treino C");
  await expect(page.getByRole("button", { name: "Remover Tríceps corda" })).toBeVisible();
  await page.getByRole("button", { name: "Criar treino" }).click();
  await expect(title(page, "Treino C")).toBeVisible();
  await saved(page);

  await page.goto("/app/treino/novo");
  await expect(name).toHaveValue("");
});

test("não cria treino sem nome", async ({ page }) => {
  await page.goto("/app/treino/novo");
  await expect(page.getByRole("button", { name: "Criar treino" })).toBeDisabled();
});
