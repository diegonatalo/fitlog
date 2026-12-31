import { describe, expect, it } from "vitest";
import { applyPending, readPending, type PendingOp } from "@/lib/pending-saves";
import type { AppData } from "@/lib/schema";
import type { WorkoutSet } from "@/types";

const set = (id: string, load: number, sessionId?: string): WorkoutSet => ({
  id,
  exerciseId: "supino-reto",
  sessionId,
  loadType: "weight",
  load,
  reps: 10,
  createdAt: 1,
});

const data = (overrides: Partial<AppData> = {}): AppData => ({
  sets: [],
  workouts: [],
  sessions: [],
  cardioSessions: [],
  cardioProfile: null,
  healthConsentAt: null,
  schedule: { days: [], rules: [] },
  restSeconds: 90,
  ...overrides,
});

describe("readPending", () => {
  const ops: PendingOp[] = [
    { method: "saveSet", args: [set("s1", 40)] },
    { method: "deleteSet", args: ["s0"] },
    { method: "saveRestSeconds", args: [120] },
  ];

  it("lê a fila guardada desta conta", () => {
    expect(readPending({ owner: "ana", ops }, "ana")).toEqual(ops);
  });

  it("não reaplica a fila de outra conta", () => {
    expect(readPending({ owner: "bia", ops }, "ana")).toEqual([]);
  });

  it("com qualquer item estragado, não reaplica nada (tudo ou nada)", () => {
    expect(readPending({ owner: "ana", ops: [...ops, { method: "saveSet", args: [{ load: 1 }] }] }, "ana")).toEqual([]);
    expect(readPending({ owner: "ana", ops: [{ method: "apagarTudo", args: [] }] }, "ana")).toEqual([]);
    expect(readPending({ owner: "ana", ops: [{ method: "deleteSet", args: [""] }] }, "ana")).toEqual([]);
    expect(readPending({ owner: "ana", ops: [{ method: "saveRestSeconds", args: [Number.NaN] }] }, "ana")).toEqual([]);
    expect(readPending("lixo", "ana")).toEqual([]);
    expect(readPending({ owner: "ana", ops: "x" }, "ana")).toEqual([]);
  });
});

describe("applyPending", () => {
  it("mostra a série nova primeiro e aplica a edição por cima da salva", () => {
    const result = applyPending(data({ sets: [set("s1", 40)] }), [
      { method: "saveSet", args: [set("s2", 50)] },
      { method: "saveSet", args: [set("s1", 45), set("s1", 40)] },
    ]);
    expect(result.sets.map((s) => [s.id, s.load])).toEqual([
      ["s2", 50],
      ["s1", 45],
    ]);
  });

  it("o término devolve à sessão as séries dela que o servidor deixou sem sessão", () => {
    const open = { id: "sess", workoutId: null, name: "Treino livre", startedAt: 1, finishedAt: null };
    const result = applyPending(data({ sets: [set("s1", 40), set("s2", 50, "outra"), set("s3", 60)] }), [
      { method: "saveSession", args: [{ ...open, finishedAt: 2 }, open, ["s1", "s2"]] },
    ]);
    expect(result.sets.map((s) => s.sessionId)).toEqual(["sess", "outra", undefined]);
  });

  it("remover a sessão leva as séries dela, e remover o treino tira ele da agenda", () => {
    const workout = { id: "w1", name: "Push", exerciseIds: [], createdAt: 1 };
    const start = data({
      sets: [set("s1", 40, "sess"), set("s2", 50)],
      sessions: [{ id: "sess", workoutId: "w1", startedAt: 1 } as AppData["sessions"][number]],
      workouts: [workout],
      schedule: { days: [{ date: "2026-12-01", plan: { type: "workout", workoutId: "w1" } }], rules: [] },
    });
    const result = applyPending(start, [
      { method: "deleteSession", args: ["sess"] },
      { method: "deleteWorkout", args: ["w1"] },
    ]);
    expect(result.sets.map((s) => s.id)).toEqual(["s2"]);
    expect(result.sessions).toEqual([]);
    expect(result.workouts).toEqual([]);
    expect(JSON.stringify(result.schedule)).not.toContain("w1");
  });

  it("autorizar os dados de saúde guarda a primeira data", () => {
    expect(applyPending(data(), [{ method: "giveHealthConsent", args: [5] }]).healthConsentAt).toBe(5);
    expect(applyPending(data({ healthConsentAt: 1 }), [{ method: "giveHealthConsent", args: [5] }]).healthConsentAt).toBe(1);
  });

  it("retirar a autorização apaga o perfil e o cardio, e mantém o resto", () => {
    const cardio = { id: "c", createdAt: 1, speedKmh: 6, inclinePct: 2, minutes: 30, weightKg: 70, kcal: 200, avgHr: 130 };
    const start = data({
      sets: [set("s1", 40)],
      healthConsentAt: 1,
      cardioProfile: { weightKg: 70, age: 30, sex: "female" },
      cardioSessions: [cardio],
    });
    const result = applyPending(start, [{ method: "revokeHealthConsent", args: [] }]);
    expect(result).toEqual(data({ sets: [set("s1", 40)] }));
  });

  it("retirar pedido antes não esconde o cardio registrado depois, em outro aparelho", () => {
    const cardio = { id: "c", createdAt: 20, speedKmh: 6, inclinePct: 2, minutes: 30, weightKg: 70, kcal: 200, avgHr: 130 };
    const op: PendingOp = { method: "revokeHealthConsent", args: [10] };
    const start = data({ healthConsentAt: 1, cardioSessions: [cardio, { ...cardio, id: "velho", createdAt: 5 }] });
    expect(applyPending(start, [op])).toEqual(data({ healthConsentAt: 1, cardioSessions: [cardio] }));
    expect(readPending({ owner: "ana", ops: [op] }, "ana")).toEqual([op]);
    expect(readPending({ owner: "ana", ops: [{ method: "revokeHealthConsent", args: ["ontem"] }] }, "ana")).toEqual([]);
  });

  it("a fila guardada aceita a autorização e a revogação, e recusa uma data estragada", () => {
    const ops: PendingOp[] = [
      { method: "giveHealthConsent", args: [5] },
      { method: "revokeHealthConsent", args: [] },
    ];
    expect(readPending({ owner: "ana", ops }, "ana")).toEqual(ops);
    expect(readPending({ owner: "ana", ops: [{ method: "giveHealthConsent", args: ["x"] }] }, "ana")).toEqual([]);
  });

  it("apagar tudo limpa os registros e mantém o descanso", () => {
    const result = applyPending(data({ sets: [set("s1", 40)], restSeconds: 120, healthConsentAt: 1 }), [{ method: "clearAllData", args: [] }]);
    expect(result).toEqual(data({ restSeconds: 120 }));
  });

  it("apagar tudo pedido antes não esconde o que foi registrado depois, em outro aparelho", () => {
    const later = { ...set("s2", 50), createdAt: 20 };
    const op: PendingOp = { method: "clearAllData", args: [10, { days: [], rules: [] }] };
    expect(applyPending(data({ sets: [later, set("s1", 40)] }), [op])).toEqual(data({ sets: [later] }));
    expect(readPending({ owner: "ana", ops: [op] }, "ana")).toEqual([op]);
    expect(readPending({ owner: "ana", ops: [{ method: "clearAllData", args: ["ontem"] }] }, "ana")).toEqual([]);
  });

  it("sem fila, devolve os dados como vieram", () => {
    const start = data({ sets: [set("s1", 40)] });
    expect(applyPending(start, [])).toBe(start);
  });
});
