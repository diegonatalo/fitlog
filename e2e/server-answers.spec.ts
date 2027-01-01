import { test, type Page } from "@playwright/test";
import { WRITE_LIMIT, writeLimitKey } from "@/lib/validation";
import { PASSWORD, expect, saved, signUpByApi, title, withDatabase } from "./fixtures";

// O que o servidor responde além de "salvo": recusas finais, o limite de gravações por
// conta e a limpeza das marcas de registros apagados.

const PREFIX = "fitlog:pending-saves:v1";
const DAY_MS = 24 * 60 * 60 * 1000;

/** Abre o app numa conta nova e devolve o id dela. */
const openAccount = async (page: Page, baseURL: string) => {
  const email = await signUpByApi(page.request, baseURL);
  await page.goto("/app/treinos");
  await expect(title(page, "Treinos")).toBeVisible();
  return withDatabase(async (db) => {
    const { rows } = await db.query<{ id: string }>(`select id from "user" where email = $1`, [email]);
    return rows[0].id;
  });
};

/** Deixa no navegador a fila de uma aba que fechou, que a aba aberta adota e envia. */
const leaveQueue = async (page: Page, owner: string, ops: unknown[]) => {
  await page.evaluate(
    ([key, value]) => localStorage.setItem(key, value),
    [`${PREFIX}:aba-fechada`, JSON.stringify({ owner, ops })],
  );
  await page.reload();
};

const queues = (page: Page) =>
  page.evaluate((prefix) => Object.keys(localStorage).filter((key) => key.startsWith(prefix)), PREFIX);

const alert = (page: Page) => page.getByRole("main").getByRole("alert");

const workout = (id: string, name: string, createdAt: number) => ({ id, name, exerciseIds: [], createdAt });

test("dado recusado sai da fila com um aviso e não trava as mudanças seguintes", async ({ page, baseURL }) => {
  const owner = await openAccount(page, baseURL!);
  await leaveQueue(page, owner, [
    // exercício fora do catálogo: o servidor responde "invalid" em vez de lançar exceção
    {
      method: "saveSet",
      args: [{ id: "serie-invalida", exerciseId: "nao-existe", loadType: "weight", load: 10, reps: 5, createdAt: Date.now() }],
    },
    { method: "saveWorkout", args: [workout("treino-depois", "Treino depois da recusa", Date.now())] },
  ]);

  await expect(alert(page)).toContainText("o servidor a recusou");
  await expect(alert(page).getByRole("button", { name: "Tentar de novo" })).toHaveCount(0);
  await saved(page);
  await expect.poll(() => queues(page)).toEqual([]);

  await page.reload();
  await expect(page.getByRole("link", { name: /Treino depois da recusa/ })).toBeVisible();
});

test("um registro novo criado há mais de 30 dias não é aceito", async ({ page, baseURL }) => {
  const owner = await openAccount(page, baseURL!);
  await leaveQueue(page, owner, [
    { method: "saveWorkout", args: [workout("treino-velho", "Treino de outra época", Date.now() - 40 * DAY_MS)] },
  ]);

  await expect(alert(page)).toContainText("mais de 30 dias para chegar ao servidor");
  await saved(page);
  await page.reload();
  await expect(title(page, "Treinos")).toBeVisible();
  await expect(page.getByText("Treino de outra época")).toHaveCount(0);
});

test("apagar tudo pedido sem sinal dias antes apaga só o que existia no pedido", async ({ page, baseURL }) => {
  const owner = await openAccount(page, baseURL!);
  const askedAt = Date.now() - 2 * DAY_MS;
  const [before, after] = ["now() - interval '3 days'", "now() - interval '1 day'"];
  await withDatabase(async (db) => {
    // os treinos de exemplo são de antes; os outros registros, um de antes e um de depois do pedido
    await db.query(`update workouts set created_at = ${before} where user_id = $1`, [owner]);
    await db.query(
      `insert into workouts (user_id, id, name, exercise_ids, created_at) values ($1, 'treino-novo', 'Treino de depois', '[]', ${after})`,
      [owner],
    );
    await db.query(
      `insert into workout_sessions (user_id, id, name, started_at, finished_at) values
         ($1, 'sessao-velha', 'Sessão velha', ${before}, ${before}), ($1, 'sessao-nova', 'Sessão nova', ${after}, ${after})`,
      [owner],
    );
    await db.query(
      `insert into workout_sets (user_id, id, exercise_id, session_id, load_type, load, reps, created_at) values
         ($1, 'serie-velha', 'ex-supino-reto', 'sessao-velha', 'weight', 40, 10, ${before}),
         ($1, 'serie-nova-na-velha', 'ex-supino-reto', 'sessao-velha', 'weight', 50, 10, ${after}),
         ($1, 'serie-nova', 'ex-supino-reto', 'sessao-nova', 'weight', 60, 10, ${after})`,
      [owner],
    );
    await db.query(`update user_settings set health_consent_at = ${before}, schedule = $2 where user_id = $1`, [
      owner,
      { days: [{ date: "2026-12-01", plan: { type: "rest" } }, { date: "2026-12-02", plan: { type: "rest" } }], rules: [] },
    ]);
  });

  await leaveQueue(page, owner, [
    { method: "clearAllData", args: [askedAt, { days: [{ date: "2026-12-01", plan: { type: "rest" } }], rules: [] }] },
  ]);
  await expect.poll(() => queues(page)).toEqual([]);
  await saved(page);
  await expect(alert(page)).toHaveCount(0);

  const left = await withDatabase(async (db) => {
    const ids = async (table: string) =>
      (await db.query<{ id: string }>(`select id from ${table} where user_id = $1 order by id`, [owner])).rows.map((r) => r.id);
    const { rows: sets } = await db.query(`select id, session_id from workout_sets where user_id = $1 order by id`, [owner]);
    const { rows: settings } = await db.query(
      `select health_consent_at, schedule from user_settings where user_id = $1`,
      [owner],
    );
    return { workouts: await ids("workouts"), sessions: await ids("workout_sessions"), sets, settings: settings[0] };
  });
  expect(left).toEqual({
    workouts: ["treino-novo"],
    sessions: ["sessao-nova"],
    sets: [
      { id: "serie-nova", session_id: "sessao-nova" },
      { id: "serie-nova-na-velha", session_id: null },
    ],
    settings: { health_consent_at: null, schedule: { days: [{ date: "2026-12-02", plan: { type: "rest" } }], rules: [] } },
  });
  // a tela mostra o mesmo que ficou no servidor
  await expect(page.getByRole("link", { name: /Treino de depois/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Push/ })).toHaveCount(0);
});

test("retirar o consentimento sem sinal dias antes mantém o cardio registrado depois", async ({ page, baseURL }) => {
  const owner = await openAccount(page, baseURL!);
  await withDatabase(async (db) => {
    await db.query(
      `insert into cardio_sessions (user_id, id, created_at, speed_kmh, incline_pct, minutes, weight_kg, kcal, avg_hr) values
         ($1, 'cardio-velho', now() - interval '3 days', 6, 0, 30, 70, 200, 120),
         ($1, 'cardio-novo', now() - interval '1 day', 6, 0, 30, 70, 200, 120)`,
      [owner],
    );
    await db.query(
      `update user_settings set health_consent_at = now() - interval '3 days', cardio_profile = $2 where user_id = $1`,
      [owner, { weightKg: 70, age: 30, sex: "female" }],
    );
  });

  const state = () =>
    withDatabase(async (db) => {
      const { rows: cardio } = await db.query<{ id: string }>(`select id from cardio_sessions where user_id = $1`, [owner]);
      const { rows } = await db.query<{ consent: boolean; profile: unknown }>(
        `select health_consent_at is not null as consent, cardio_profile as profile from user_settings where user_id = $1`,
        [owner],
      );
      return { cardio: cardio.map((row) => row.id), ...rows[0] };
    });

  await leaveQueue(page, owner, [{ method: "revokeHealthConsent", args: [Date.now() - 2 * DAY_MS] }]);
  await expect.poll(() => queues(page)).toEqual([]);
  await saved(page);
  await expect(alert(page)).toHaveCount(0);
  expect(await state()).toEqual({ cardio: ["cardio-novo"], consent: true, profile: null });

  // pedido com sinal: apaga tudo na hora
  await leaveQueue(page, owner, [{ method: "revokeHealthConsent", args: [Date.now()] }]);
  await expect.poll(() => queues(page)).toEqual([]);
  await saved(page);
  expect(await state()).toEqual({ cardio: [], consent: false, profile: null });
});

test("autorizar e retirar no mesmo período sem sinal não deixa o perfil salvo", async ({ page, baseURL }) => {
  const owner = await openAccount(page, baseURL!);
  const profile = { weightKg: 70, age: 30, sex: "female" };
  const [given, withdrawn, again] = [3, 2, 1].map((days) => Date.now() - days * DAY_MS);
  const state = () =>
    withDatabase(async (db) => {
      const { rows } = await db.query<{ consent: Date | null; profile: unknown }>(
        `select health_consent_at as consent, cardio_profile as profile from user_settings where user_id = $1`,
        [owner],
      );
      return rows[0];
    });
  const period = [
    { method: "giveHealthConsent", args: [given] },
    { method: "saveCardioProfile", args: [profile] },
    { method: "revokeHealthConsent", args: [withdrawn] },
  ];

  await leaveQueue(page, owner, period);
  await expect.poll(() => queues(page)).toEqual([]);
  await saved(page);
  await expect(alert(page)).toHaveCount(0);
  expect(await state()).toEqual({ consent: null, profile: null });

  // autorizar de novo depois da retirada vale, com a hora em que foi dada
  await leaveQueue(page, owner, [
    ...period,
    { method: "giveHealthConsent", args: [again] },
    { method: "saveCardioProfile", args: [profile] },
  ]);
  await expect.poll(() => queues(page)).toEqual([]);
  await saved(page);
  const { consent, profile: kept } = await state();
  expect(kept).toEqual(profile);
  expect(Math.abs(consent!.getTime() - again)).toBeLessThan(60_000);
});

test("passando do limite de gravações, a mudança espera e é salva depois", async ({ page, baseURL }) => {
  const owner = await openAccount(page, baseURL!);
  const key = writeLimitKey(owner);
  await withDatabase((db) =>
    db.query(
      `insert into rate_limit (id, key, count, last_request) values ($1, $1, $2, $3)
       on conflict (key) do update set count = excluded.count, last_request = excluded.last_request`,
      [key, WRITE_LIMIT.max, Date.now()],
    ),
  );

  await page.goto("/app/treino/novo");
  await page.getByRole("textbox", { name: "Nome do treino" }).fill("Treino na espera");
  await page.getByRole("textbox", { name: "Buscar exercício" }).fill("Supino reto");
  await page.getByRole("button", { name: /Supino reto/, pressed: false }).first().click();
  await page.getByRole("button", { name: "Criar treino" }).click();
  await expect(alert(page)).toContainText("Muitas mudanças em pouco tempo");

  // a janela acaba: a próxima tentativa passa
  await withDatabase((db) => db.query(`update rate_limit set last_request = 0 where key = $1`, [key]));
  await alert(page).getByRole("button", { name: "Tentar de novo" }).click();
  await saved(page);
  await page.goto("/app/treinos");
  await page.reload();
  await expect(page.getByRole("link", { name: /Treino na espera/ })).toBeVisible();

  // excluir a conta apaga também a contagem (a linha não tem chave estrangeira)
  await page.goto("/app/ajustes");
  await page.getByRole("button", { name: "Excluir conta" }).click();
  await page.getByRole("alertdialog").getByLabel("Sua senha").fill(PASSWORD);
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir conta" }).click();
  await expect(page).toHaveURL("/");
  const left = await withDatabase((db) => db.query(`select 1 from rate_limit where key = $1`, [key]));
  expect(left.rowCount).toBe(0);
});

test("apagar guarda a marca do apagado e limpa as marcas antigas", async ({ page, baseURL }) => {
  const owner = await openAccount(page, baseURL!);
  await withDatabase((db) =>
    db.query(
      `insert into deleted_records (user_id, id, deleted_at) values
         ($1, 'marca-velha', now() - interval '3 months'), ($1, 'marca-recente', now() - interval '20 days')`,
      [owner],
    ),
  );

  await page.getByRole("link", { name: /Push/ }).click();
  await page.getByRole("button", { name: "Excluir treino" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir" }).click();
  await expect(title(page, "Treinos")).toBeVisible();
  await saved(page);

  const marks = await withDatabase(async (db) => {
    const { rows } = await db.query<{ id: string }>(
      `select id from deleted_records where user_id = $1 and id like 'marca-%' order by id`,
      [owner],
    );
    const { rows: all } = await db.query(`select 1 from deleted_records where user_id = $1`, [owner]);
    return { kept: rows.map((row) => row.id), total: all.length };
  });
  expect(marks.kept).toEqual(["marca-recente"]);
  // a recente e a do treino apagado agora
  expect(marks.total).toBe(2);
});

test("as marcas do apagado têm teto por conta: um script apagando ids inventados não enche o banco", async ({
  page,
  baseURL,
}) => {
  const owner = await openAccount(page, baseURL!);
  // a conta já no teto, com marcas velhas (ainda dentro do prazo)
  await withDatabase((db) =>
    db.query(
      `insert into deleted_records (user_id, id, deleted_at)
       select $1, 'inventado-' || n, now() - interval '30 days' - n * interval '1 second'
       from generate_series(1, 20000) as n`,
      [owner],
    ),
  );

  await page.getByRole("link", { name: /Push/ }).click();
  await page.getByRole("button", { name: "Excluir treino" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir" }).click();
  await expect(title(page, "Treinos")).toBeVisible();
  await saved(page);

  const marks = await withDatabase(async (db) => {
    const { rows } = await db.query<{ total: number; oldest: boolean }>(
      `select count(*)::int as total,
         bool_or(id = 'inventado-20000') as oldest
       from deleted_records where user_id = $1`,
      [owner],
    );
    return rows[0];
  });
  // o treino apagado agora entrou, e a marca mais velha saiu
  expect(marks).toEqual({ total: 20000, oldest: false });
});
