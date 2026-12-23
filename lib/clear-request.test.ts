import { describe, expect, it } from "vitest";
import { CLEAR_NOW_MS, clearCutoff, clearOlder, clearSchedule, revokeOlder } from "@/lib/clear-request";
import type { AppData } from "@/lib/schema";
import type { Schedule, WorkoutSet } from "@/types";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 22);
const EMPTY: Schedule = { days: [], rules: [] };

describe("clearCutoff", () => {
  it("um pedido que chega na hora apaga tudo", () => {
    expect(clearCutoff({ requestedAt: NOW, sentAt: NOW + CLEAR_NOW_MS - 1 }, NOW)).toBeNull();
  });

  it("um pedido que esperou vale para a hora em que foi feito", () => {
    expect(clearCutoff({ requestedAt: NOW - 3 * DAY, sentAt: NOW }, NOW)).toBe(NOW - 3 * DAY);
  });

  it("com o relógio do aparelho atrasado, a espera é descontada da hora do servidor", () => {
    const late = NOW - 30 * DAY;
    expect(clearCutoff({ requestedAt: late - DAY, sentAt: late }, NOW)).toBe(NOW - DAY);
  });

  it("com o relógio adiantado, sai também o que foi registrado nele antes do pedido", () => {
    const ahead = NOW + DAY;
    expect(clearCutoff({ requestedAt: ahead - DAY / 2, sentAt: ahead }, NOW)).toBe(ahead - DAY / 2);
  });
});

describe("clearSchedule", () => {
  const legs = { type: "workout", workoutId: "novo" } as const;

  it("tira o que já estava na agenda e deixa o que foi planejado depois", () => {
    const before: Schedule = {
      days: [
        { date: "2026-12-01", plan: { type: "rest" } },
        { date: "2026-12-02", plan: { type: "rest" } },
      ],
      rules: [{ id: "r1", weekday: 1, from: "2026-12-01", plan: { type: "rest" } }],
    };
    const current: Schedule = {
      days: [before.days[0], { date: "2026-12-02", plan: legs }, { date: "2026-12-03", plan: legs }],
      rules: [...before.rules, { id: "r2", weekday: 2, from: "2026-12-01", plan: legs }],
    };
    expect(clearSchedule(before, current, ["novo"])).toEqual({ days: current.days.slice(1), rules: [current.rules[1]] });
  });

  it("um plano novo de um treino que foi apagado também sai", () => {
    const current: Schedule = { days: [{ date: "2026-12-03", plan: { type: "workout", workoutId: "velho" } }], rules: [] };
    expect(clearSchedule(EMPTY, current, ["novo"]).days).toEqual([]);
  });
});

describe("clearOlder", () => {
  const set = (id: string, createdAt: number, sessionId?: string): WorkoutSet => ({
    id,
    exerciseId: "ex-supino-reto",
    sessionId,
    loadType: "weight",
    load: 40,
    reps: 10,
    createdAt,
  });
  const cardio = (id: string, createdAt: number) => ({
    id,
    createdAt,
    speedKmh: 6,
    inclinePct: 0,
    minutes: 30,
    weightKg: 70,
    kcal: 200,
    avgHr: 120,
  });
  const profile = { weightKg: 70, age: 30, sex: "female" } as const;
  const data: AppData = {
    sets: [set("velha", 1, "s1"), set("nova-treino-velho", 11, "s1"), set("nova", 12, "s2")],
    workouts: [
      { id: "w1", name: "Velho", exerciseIds: [], createdAt: 1 },
      { id: "w2", name: "Novo", exerciseIds: [], createdAt: 11 },
    ],
    sessions: [
      { id: "s1", workoutId: "w1", name: "Velho", startedAt: 1, finishedAt: null },
      { id: "s2", workoutId: "w2", name: "Novo", startedAt: 11, finishedAt: null },
    ],
    cardioSessions: [cardio("c1", 1)],
    cardioProfile: profile,
    healthConsentAt: 1,
    schedule: EMPTY,
    restSeconds: 120,
  };

  it("fica só o que foi registrado depois do pedido, e a série nova de um treino antigo fica sem ele", () => {
    expect(clearOlder(data, 10, EMPTY)).toEqual({
      ...data,
      sets: [{ ...data.sets[1], sessionId: undefined }, data.sets[2]],
      workouts: [data.workouts[1]],
      sessions: [data.sessions[1]],
      cardioSessions: [],
      cardioProfile: null,
      healthConsentAt: null,
    });
  });

  it("a autorização dada depois fica, com o perfil", () => {
    expect(clearOlder({ ...data, healthConsentAt: 11 }, 10, EMPTY)).toMatchObject({
      healthConsentAt: 11,
      cardioProfile: profile,
    });
  });

  it("um cardio novo mantém a autorização, mas não o perfil de antes", () => {
    const result = clearOlder({ ...data, cardioSessions: [cardio("c1", 1), cardio("c2", 11)] }, 10, EMPTY);
    expect(result.cardioSessions.map((c) => c.id)).toEqual(["c2"]);
    expect(result).toMatchObject({ healthConsentAt: 1, cardioProfile: null });
  });

  it("retirar o consentimento segue a mesma regra e só mexe nos dados de saúde", () => {
    const mixed = { ...data, cardioSessions: [cardio("c1", 1), cardio("c2", 11)] };
    expect(revokeOlder(mixed, 10)).toEqual({ ...data, cardioSessions: [cardio("c2", 11)], cardioProfile: null });
    expect(revokeOlder(data, 10)).toEqual({ ...data, cardioSessions: [], cardioProfile: null, healthConsentAt: null });
    expect(revokeOlder({ ...data, healthConsentAt: 11 }, 10)).toMatchObject({ healthConsentAt: 11, cardioProfile: profile });
  });
});
