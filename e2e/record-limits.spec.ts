import { RECORD_LIMITS } from "@/lib/validation";
import { test } from "@playwright/test";
import { expect, saved, signUpByApi, title, withDatabase } from "./fixtures";

// Encher uma conta pela tela levaria horas: os registros que faltam entram direto no banco.

test("com a conta no limite de treinos, o novo não é salvo e a tela avisa", async ({ page, baseURL }) => {
  const email = await signUpByApi(page.request, baseURL!);
  // a primeira visita cria os treinos de exemplo
  await page.goto("/app/treinos");
  await expect(title(page, "Treinos")).toBeVisible();

  await withDatabase(async (db) => {
    const { rows } = await db.query<{ id: string; total: number }>(
      `select u.id, (select count(*)::int from workouts w where w.user_id = u.id) as total
       from "user" u where u.email = $1`,
      [email],
    );
    const [{ id, total }] = rows;
    await db.query(
      `insert into workouts (user_id, id, name, exercise_ids, created_at)
       select $1, 'seed-' || g, 'Treino antigo ' || g, '[]'::jsonb, now() - g * interval '1 minute'
       from generate_series(1, $2::int) g`,
      [id, RECORD_LIMITS.workouts - total],
    );
  });

  await page.goto("/app/treino/novo");
  await page.getByRole("textbox", { name: "Nome do treino" }).fill("Treino a mais");
  await page.getByRole("textbox", { name: "Buscar exercício" }).fill("Supino reto");
  await page.getByRole("button", { name: /Supino reto/, pressed: false }).first().click();
  await page.getByRole("button", { name: "Criar treino" }).click();

  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toContainText("chegou ao limite de registros");
  // é uma recusa, não falha de rede: nada fica tentando de novo
  await expect(alert.getByRole("button", { name: "Tentar de novo" })).toHaveCount(0);
  await saved(page);

  await page.goto("/app/treinos");
  await page.reload();
  await expect(title(page, "Treinos")).toBeVisible();
  await expect(page.getByText("Treino a mais")).toHaveCount(0);
});
