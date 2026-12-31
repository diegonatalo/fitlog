import { describe, expect, it } from "vitest";
import {
  DELETED_KEEP_MS,
  LIMITS,
  RECORD_LIMITS,
  STALE_CREATE_MS,
  WRITE_LIMIT,
  atRecordLimit,
  writeLimitKey,
  isStaleCreate,
} from "@/lib/validation";
import {
  normalizeCardioProfile,
  normalizeCardioSession,
  normalizeClearRequest,
  normalizeEraseRequest,
  normalizeSchedule,
  normalizeList,
  normalizeSession,
  normalizeSet,
  normalizeWorkout,
  idSchema,
} from "@/lib/schema";
import { sessionKcal } from "@/lib/cardio";
import { clearCutoff } from "@/lib/clear-request";
import { EXERCISES } from "@/lib/exercises";
import { parseSetInput } from "@/lib/set-input";
import { equipmentMeta, loadTypeMeta } from "@/types";

describe("normalizeClearRequest", () => {
  it("aceita o pedido com as datas e a agenda, e recusa sem as datas", () => {
    const request = { requestedAt: Date.UTC(2026, 0, 1), sentAt: Date.UTC(2026, 0, 2), schedule: { days: [], rules: [] } };
    expect(normalizeClearRequest(request)).toEqual(request);
    expect(normalizeClearRequest({ ...request, schedule: "x" })).toBeNull();
    expect(normalizeClearRequest({ schedule: request.schedule })).toBeNull();
    expect(normalizeClearRequest(null)).toBeNull();
    const { requestedAt, sentAt } = request;
    expect(normalizeEraseRequest({ requestedAt, sentAt })).toEqual({ requestedAt, sentAt });
    expect(normalizeEraseRequest({ requestedAt })).toBeNull();
  });

  it("com o relógio do aparelho dias adiantado, a espera do pedido continua a mesma", () => {
    const now = Date.now();
    const hours = 3_600_000;
    const sentAt = now + 72 * hours;
    const request = { requestedAt: sentAt - 12 * hours, sentAt };
    for (const normalized of [
      normalizeEraseRequest(request)!,
      normalizeClearRequest({ ...request, schedule: { days: [], rules: [] } })!,
    ]) {
      expect(normalized.sentAt - normalized.requestedAt).toBe(12 * hours);
      expect(normalized.requestedAt).toBeLessThanOrEqual(Date.now() + 24 * hours);
      // com a espera, só sai o que existia no pedido, e não tudo
      expect(clearCutoff(normalized, now)).not.toBeNull();
    }
  });
});

describe("normalizeSet", () => {
  const base = {
    id: "s1",
    exerciseId: "ex-supino-reto",
    equipment: "barbell",
    load: 40,
    reps: 10,
    loadType: "weight",
    createdAt: Date.UTC(2026, 0, 1),
  };
  const lenient = { strict: false };

  it("mantém uma série válida", () => {
    expect(normalizeSet(base)).toMatchObject({ load: 40, reps: 10, loadType: "weight", equipment: "barbell" });
  });

  it("recusa repetições que a tela não aceita", () => {
    expect(normalizeSet({ ...base, reps: 8.6 })).toBeNull();
    expect(normalizeSet({ ...base, reps: 0 })).toBeNull();
    expect(normalizeSet({ ...base, reps: "x" })).toBeNull();
  });

  it("aceita carga zero só onde a tela aceita (corporal)", () => {
    expect(normalizeSet({ ...base, load: 0 })).toBeNull();
    expect(normalizeSet({ ...base, equipment: "machine", load: 0 })).toBeNull();
    const pushUp = { ...base, exerciseId: "ex-flexao-de-braco", equipment: "bodyweight", loadType: "bodyweight" };
    expect(normalizeSet({ ...pushUp, load: 0 })?.load).toBe(0);
    expect(normalizeSet({ ...base, load: -1 })).toBeNull();
    expect(normalizeSet({ ...base, load: undefined })).toBeNull();
  });

  it("tira o tipo de carga do equipamento", () => {
    expect(normalizeSet({ ...base, equipment: "machine", loadType: "weight" })?.loadType).toBe("plates");
    expect(normalizeSet({ ...base, equipment: undefined, loadType: "plates" })?.loadType).toBe("plates");
  });

  it("no tempo, a série tem sempre 1 repetição", () => {
    const plank = { ...base, exerciseId: "ex-prancha", equipment: "time", loadType: "time", load: 2 };
    expect(normalizeSet({ ...plank, reps: 12 })).toMatchObject({ loadType: "time", reps: 1 });
    expect(normalizeSet({ ...plank, reps: undefined })?.reps).toBe(1);
  });

  it("recusa carga e repetições acima do teto, que estourariam o banco", () => {
    expect(normalizeSet({ ...base, load: 2000, reps: 1000 })).toMatchObject({ load: 2000, reps: 1000 });
    expect(normalizeSet({ ...base, load: 1e300 })).toBeNull();
    expect(normalizeSet({ ...base, reps: 99_999_999_999 })).toBeNull();
    const plank = { ...base, exerciseId: "ex-prancha", equipment: "time", loadType: "time" };
    // acima do teto da tela (180 min): as séries antigas continuam valendo ao carregar e sincronizar
    expect(normalizeSet({ ...plank, load: 86_400 })?.load).toBe(86_400);
    expect(normalizeSet({ ...plank, load: 86_400 }, lenient)?.load).toBe(86_400);
    expect(normalizeSet({ ...plank, load: 86_401 })).toBeNull();
  });

  it("exige id e um exercício do catálogo, com um equipamento dele", () => {
    expect(normalizeSet({ ...base, id: "" })).toBeNull();
    expect(normalizeSet({ ...base, exerciseId: undefined })).toBeNull();
    expect(normalizeSet({ ...base, exerciseId: "ex-inventado" })).toBeNull();
    expect(normalizeSet({ ...base, equipment: "cable" })).toBeNull();
  });

  it("aceita série antiga sem equipamento e ignora o desconhecido", () => {
    expect(normalizeSet({ ...base, equipment: "dumbbell" })?.equipment).toBe("dumbbell");
    expect(normalizeSet({ ...base, equipment: "foguete" })?.equipment).toBeUndefined();
    expect(normalizeSet({ ...base, equipment: undefined })).toMatchObject({ loadType: "weight", equipment: undefined });
  });

  it("aceita toda série que a tela cria", () => {
    for (const exercise of EXERCISES) {
      for (const gear of exercise.equipments) {
        const type = equipmentMeta(gear).loadType;
        const meta = loadTypeMeta(type);
        for (const load of meta.allowZero ? ["0", "1"] : ["0.5", "1"]) {
          const input = parseSetInput(load, "1", meta);
          expect(input.valid).toBe(true);
          const set = { ...base, exerciseId: exercise.id, equipment: gear, loadType: type, load: input.load, reps: input.reps };
          expect(normalizeSet(set), `${exercise.id} ${gear}`).not.toBeNull();
        }
      }
    }
  });

  it("sem strict, só arruma uma série antiga fora da regra", () => {
    const old = { ...base, exerciseId: "ex-sumido", load: 0, reps: 0 };
    expect(normalizeSet(old)).toBeNull();
    expect(normalizeSet(old, lenient)).toMatchObject({ load: 0, reps: 1 });
    expect(normalizeSet({ ...base, load: -1 }, lenient)).toBeNull();
    expect(normalizeSet({ ...base, load: 1e300 }, lenient)).toBeNull();
  });

  it("traz datas absurdas para uma faixa possível", () => {
    const future = normalizeSet({ ...base, createdAt: 1e20 })!.createdAt;
    expect(future).toBeLessThanOrEqual(Date.now() + 86_400_000);
    expect(Number.isNaN(new Date(future).getTime())).toBe(false);
    expect(normalizeSet({ ...base, createdAt: -5 })?.createdAt).toBe(Date.UTC(2000, 0, 1));
  });

  it("limpa observação vazia", () => {
    expect(normalizeSet({ ...base, note: "   " })?.note).toBeUndefined();
    expect(normalizeSet({ ...base, note: " ok " })?.note).toBe("ok");
  });
});

describe("normalizeWorkout", () => {
  it("filtra ids de exercícios que não são texto", () => {
    expect(normalizeWorkout({ id: "w", name: "Push", exerciseIds: ["a", 1, null, "b"] })?.exerciseIds).toEqual([
      "a",
      "b",
    ]);
  });

  it("aceita treino sem lista de exercícios", () => {
    expect(normalizeWorkout({ id: "w", name: "Push" })?.exerciseIds).toEqual([]);
  });

  it("exige nome", () => {
    expect(normalizeWorkout({ id: "w", name: " " })).toBeNull();
  });
});

describe("normalizeSession", () => {
  it("usa Treino livre quando falta o nome e mantém a sessão em andamento", () => {
    expect(normalizeSession({ id: "s", startedAt: 10 })).toMatchObject({
      name: "Treino livre",
      workoutId: null,
      finishedAt: null,
    });
  });

  it("um término antes do início vira o próprio início", () => {
    const startedAt = Date.UTC(2026, 0, 1, 10);
    expect(normalizeSession({ id: "s", startedAt, finishedAt: startedAt - 3_600_000 })?.finishedAt).toBe(startedAt);
    expect(normalizeSession({ id: "s", startedAt, finishedAt: startedAt + 60_000 })?.finishedAt).toBe(startedAt + 60_000);
  });

  it("exige id e início", () => {
    expect(normalizeSession({ id: "s" })).toBeNull();
    expect(normalizeSession({ startedAt: 1 })).toBeNull();
  });
});

describe("cardio", () => {
  const session = {
    id: "c1",
    createdAt: Date.UTC(2026, 0, 1),
    speedKmh: 6,
    inclinePct: 5,
    minutes: 30,
    weightKg: 70,
    kcal: 200,
    avgHr: 130,
  };

  it("normalizeCardioSession mantém uma sessão completa e recalcula as calorias", () => {
    const kcal = sessionKcal(session, session.weightKg);
    expect(normalizeCardioSession({ ...session, kcal })).toEqual({ ...session, kcal });
    expect(normalizeCardioSession({ ...session, kcal: 99_999 })?.kcal).toBe(kcal);
  });

  it("normalizeCardioSession recusa valores fora das faixas da tela", () => {
    expect(normalizeCardioSession({ ...session, speedKmh: -6 })).toBeNull();
    expect(normalizeCardioSession({ ...session, speedKmh: 26 })).toBeNull();
    expect(normalizeCardioSession({ ...session, inclinePct: -1 })).toBeNull();
    expect(normalizeCardioSession({ ...session, inclinePct: 21 })).toBeNull();
    expect(normalizeCardioSession({ ...session, minutes: 0 })).toBeNull();
    expect(normalizeCardioSession({ ...session, minutes: 301 })).toBeNull();
    expect(normalizeCardioSession({ ...session, weightKg: 1e6 })).toBeNull();
    expect(normalizeCardioSession({ ...session, avgHr: -130 })).toBeNull();
    expect(normalizeCardioSession({ ...session, avgHr: 400 })).toBeNull();
    const edge = { ...session, speedKmh: 25, inclinePct: 20, minutes: 300, weightKg: 300 };
    expect(normalizeCardioSession(edge)).not.toBeNull();
  });

  it("normalizeCardioSession descarta sessão com campo faltando", () => {
    expect(normalizeCardioSession({ ...session, avgHr: undefined })).toBeNull();
    expect(normalizeCardioSession({ ...session, kcal: "200" })).toBeNull();
  });

  it("normalizeCardioProfile exige peso, idade e sexo válidos", () => {
    expect(normalizeCardioProfile({ weightKg: 70, age: 30, sex: "female" })).toEqual({
      weightKg: 70,
      age: 30,
      sex: "female",
    });
    expect(normalizeCardioProfile({ weightKg: 0, age: 30, sex: "male" })).toBeNull();
    expect(normalizeCardioProfile({ weightKg: -70, age: 30, sex: "male" })).toBeNull();
    expect(normalizeCardioProfile({ weightKg: 1e6, age: 30, sex: "male" })).toBeNull();
    expect(normalizeCardioProfile({ weightKg: 70, age: -30, sex: "male" })).toBeNull();
    expect(normalizeCardioProfile({ weightKg: 70, age: 101, sex: "male" })).toBeNull();
    expect(normalizeCardioProfile({ weightKg: 70, age: 17, sex: "male" })).toBeNull();
    expect(normalizeCardioProfile({ weightKg: 30, age: 18, sex: "male" })).not.toBeNull();
    expect(normalizeCardioProfile({ weightKg: 70, age: 30, sex: "x" })).toBeNull();
    expect(normalizeCardioProfile(null)).toBeNull();
  });
});

describe("normalizeSchedule", () => {
  it("devolve agenda vazia para lixo", () => {
    for (const v of [null, "x", [], 7, undefined]) {
      expect(normalizeSchedule(v)).toEqual({ days: [], rules: [] });
    }
  });

  it("descarta dias e regras inválidos e mantém os bons", () => {
    const out = normalizeSchedule({
      days: [
        { date: "2026-11-02", plan: { type: "rest" } },
        { date: "2026-02-30", plan: { type: "rest" } },
        { date: "2026-11-03", plan: { type: "workout" } },
        { date: "2026-11-04", plan: { type: "workout", workoutId: "w" } },
      ],
      rules: [
        { id: "r", weekday: 2, from: "2026-11-03", plan: { type: "none" } },
        { id: "r", weekday: 9, from: "2026-11-03", plan: { type: "rest" } },
        { id: "", weekday: 1, from: "2026-11-03", plan: { type: "rest" } },
      ],
    });
    expect(out.days.map((d) => d.date)).toEqual(["2026-11-02", "2026-11-04"]);
    expect(out.rules).toHaveLength(1);
  });
});

describe("normalizeList", () => {
  it("descarta itens inválidos e devolve null se não for lista", () => {
    const result = normalizeList([{ id: "w", name: "A" }, 1, null], normalizeWorkout);
    expect(result).toHaveLength(1);
    expect(normalizeList({}, normalizeWorkout)).toBeNull();
    expect(normalizeList(undefined, normalizeWorkout)).toBeNull();
  });
});

describe("limites", () => {
  const long = (n: number) => "a".repeat(n);

  it("a conta guarda até o teto de cada tipo de registro, e não mais", () => {
    expect(atRecordLimit("sets", RECORD_LIMITS.sets - 1)).toBe(false);
    expect(atRecordLimit("sets", RECORD_LIMITS.sets)).toBe(true);
    expect(atRecordLimit("cardioSessions", 0)).toBe(false);
    expect(atRecordLimit("cardioSessions", RECORD_LIMITS.cardioSessions + 10)).toBe(true);
  });

  it("um registro novo criado há mais de 30 dias é velho demais para ser aceito", () => {
    const now = Date.UTC(2026, 11, 3);
    expect(isStaleCreate(now, now)).toBe(false);
    expect(isStaleCreate(now - STALE_CREATE_MS, now)).toBe(false);
    expect(isStaleCreate(now - STALE_CREATE_MS - 1, now)).toBe(true);
  });

  it("a marca do apagado dura mais que o prazo do registro novo, com folga para relógio atrasado", () => {
    expect(DELETED_KEEP_MS - STALE_CREATE_MS).toBeGreaterThanOrEqual(30 * 24 * 60 * 60 * 1000);
  });

  it("o limite de gravações passa de uma série a cada poucos segundos", () => {
    // 20 séries por minuto, cada uma com a edição da sessão, ainda cabem com folga
    expect(WRITE_LIMIT.max / (WRITE_LIMIT.windowMs / 60_000)).toBeGreaterThanOrEqual(40 * 5);
  });

  it("o contador de gravações da conta tem chave própria do fitlog em rate_limit", () => {
    expect(writeLimitKey("u1")).toBe("fitlog:writes:u1");
  });

  it("recusa ids mais longos que o limite", () => {
    expect(normalizeWorkout({ id: long(LIMITS.id + 1), name: "A" })).toBeNull();
    expect(normalizeWorkout({ id: long(LIMITS.id), name: "A" })).not.toBeNull();
  });

  it("corta nomes e anotações longas", () => {
    expect(normalizeWorkout({ id: "w", name: long(500) })?.name).toHaveLength(LIMITS.name);
    const set = normalizeSet({ id: "s", exerciseId: "ex-prancha", load: 1, reps: 1, note: long(1000) });
    expect(set?.note).toHaveLength(LIMITS.setNote);
    const session = normalizeSession({ id: "x", startedAt: 1, note: long(5000) });
    expect(session?.note).toHaveLength(LIMITS.sessionNote);
  });

  it("limita e tira repetidos dos exercícios de um treino", () => {
    const ids = Array.from({ length: LIMITS.exercisesPerWorkout + 50 }, (_, i) => `ex-${i}`);
    expect(normalizeWorkout({ id: "w", name: "A", exerciseIds: ids })?.exerciseIds).toHaveLength(
      LIMITS.exercisesPerWorkout,
    );
    expect(normalizeWorkout({ id: "w", name: "A", exerciseIds: ["a", "a", "b"] })?.exerciseIds).toEqual(["a", "b"]);
  });

  it("guarda só os dias mais recentes da agenda", () => {
    const days = Array.from({ length: LIMITS.scheduleDays + 10 }, (_, i) => ({
      date: `2026-01-${String((i % 28) + 1).padStart(2, "0")}`,
      plan: { type: "rest" },
    }));
    const schedule = normalizeSchedule({ days, rules: [] });
    expect(schedule.days).toHaveLength(LIMITS.scheduleDays);
  });
});

describe("idSchema (o id das exclusões)", () => {
  it("aceita os ids do app e recusa vazio ou grande demais (cada um vira uma marca no banco)", () => {
    expect(idSchema.safeParse("abc-123").success).toBe(true);
    expect(idSchema.safeParse("x".repeat(LIMITS.id)).success).toBe(true);
    expect(idSchema.safeParse("x".repeat(LIMITS.id + 1)).success).toBe(false);
    expect(idSchema.safeParse("   ").success).toBe(false);
    expect(idSchema.safeParse(42).success).toBe(false);
  });
});
