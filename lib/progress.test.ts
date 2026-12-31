import { describe, expect, it } from "vitest";
import type { WorkoutSession, WorkoutSet } from "@/types";
import {
  consistencyGrid,
  consistencySummary,
  previousBest,
  recentRecords,
  weekOverWeek,
  weekStreak,
  weeklyVolume,
} from "@/lib/progress";

// 2026-11-24 é uma terça; a semana começa na segunda, 23
const TODAY = "2026-11-24";
const at = (key: string, hour = 10) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, hour).getTime();
};

let seq = 0;
const set = (day: string, load: number, reps: number, patch: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id: `t${seq++}`,
  exerciseId: "ex-supino-reto",
  loadType: "weight",
  load,
  reps,
  createdAt: at(day),
  ...patch,
});

describe("weeklyVolume", () => {
  it("soma kg × repetições por semana, da mais antiga à atual", () => {
    const sets = [
      set("2026-11-23", 60, 10), // semana atual
      set("2026-11-24", 50, 10),
      set("2026-11-22", 40, 10), // domingo da semana anterior
      set("2026-11-01", 100, 1), // fora da janela de 3 semanas
      set("2026-11-24", 5, 30, { loadType: "plates" }), // sem peso em kg
    ];
    expect(weeklyVolume(sets, TODAY, 3)).toEqual([
      { start: "2026-11-09", volume: 0 },
      { start: "2026-11-16", volume: 400 },
      { start: "2026-11-23", volume: 1100 },
    ]);
  });
});

describe("weekOverWeek", () => {
  // de segunda (16/11) a domingo (22/11), 100 kg por dia; na semana seguinte, 110 kg por dia
  const days = Array.from({ length: 7 }, (_, i) => i);
  const last = days.map((i) => set(`2026-11-${16 + i}`, 10, 10));
  const current = days.map((i) => set(`2026-11-${23 + i}`, 11, 10));

  it("em cada dia da semana, compara com o mesmo trecho da anterior", () => {
    for (const i of days) {
      const today = `2026-11-${23 + i}`;
      expect(weekOverWeek([...last, ...current.slice(0, i + 1)], today), today).toBe(10);
    }
  });

  it("na segunda, só a segunda anterior conta", () => {
    expect(weekOverWeek([set("2026-11-16", 50, 10), set("2026-11-18", 500, 10), set("2026-11-23", 25, 10)], "2026-11-23")).toBe(-50);
  });

  it("sem volume no mesmo trecho da semana anterior, não há comparação", () => {
    expect(weekOverWeek([set("2026-11-19", 50, 10), set("2026-11-23", 50, 10)], TODAY)).toBeNull();
    expect(weekOverWeek([set("2026-11-17", 5, 10, { loadType: "plates" }), set("2026-11-23", 50, 10)], TODAY)).toBeNull();
  });
});

describe("consistencyGrid", () => {
  it("monta uma coluna por semana e marca treinos e dias futuros", () => {
    const grid = consistencyGrid(new Set(["2026-11-17", "2026-11-23"]), TODAY, 2);
    expect(grid).toHaveLength(2);
    expect(grid[0][0].key).toBe("2026-11-16");
    expect(grid[1][6].key).toBe("2026-11-29");
    expect(grid[0][1].trained).toBe(true);
    expect(grid[1][0].trained).toBe(true);
    expect(grid[1][1]).toMatchObject({ key: TODAY, future: false });
    expect(grid[1][2].future).toBe(true);
  });
});

describe("weekStreak", () => {
  it("conta semanas seguidas com treino até a atual", () => {
    const days = new Set(["2026-11-23", "2026-11-18", "2026-11-10", "2026-10-20"]);
    expect(weekStreak(days, TODAY)).toBe(3);
  });

  it("a semana atual ainda sem treino não quebra a sequência", () => {
    expect(weekStreak(new Set(["2026-11-18", "2026-11-10"]), TODAY)).toBe(2);
  });

  it("uma semana vazia no meio zera a contagem", () => {
    expect(weekStreak(new Set(["2026-11-03"]), TODAY)).toBe(0);
  });
});

describe("recentRecords", () => {
  it("lista recordes de cada exercício, do mais novo ao mais antigo", () => {
    const supino1 = set("2026-11-10", 60, 10);
    const supino2 = set("2026-11-17", 62.5, 10);
    const agacho1 = set("2026-11-11", 100, 5, { exerciseId: "ex-agachamento" });
    const agacho2 = set("2026-11-20", 105, 5, { exerciseId: "ex-agachamento" });
    const supino3 = set("2026-11-24", 62.5, 8);
    const records = recentRecords([supino1, supino2, agacho1, agacho2, supino3], 5);
    expect(records.map((r) => r.id)).toEqual([agacho2.id, supino2.id]);
  });

  it("um exercício não conta como recorde só por passar a carga de outro", () => {
    const pesado = set("2026-11-10", 100, 5, { exerciseId: "ex-agachamento" });
    const leve1 = set("2026-11-11", 20, 10, { exerciseId: "ex-rosca" });
    const leve2 = set("2026-11-12", 22, 10, { exerciseId: "ex-rosca" });
    expect(recentRecords([pesado, leve1, leve2], 5).map((r) => r.id)).toEqual([leve2.id]);
  });
});

describe("previousBest", () => {
  it("devolve a série mais pesada do mesmo exercício antes do recorde", () => {
    const a = set("2026-11-03", 60, 10);
    const b = set("2026-11-10", 57.5, 12);
    const outro = set("2026-11-11", 100, 5, { exerciseId: "ex-agachamento" });
    const recorde = set("2026-11-17", 62.5, 10);
    const depois = set("2026-11-20", 70, 5);
    expect(previousBest([a, b, outro, recorde, depois], recorde)?.id).toBe(a.id);
  });

  it("compara só o mesmo tipo de carga e devolve null sem marca anterior", () => {
    const halter = set("2026-11-03", 30, 10, { equipment: "dumbbell" });
    const barra = set("2026-11-10", 60, 10, { equipment: "barbell" });
    expect(previousBest([halter, barra], barra)).toBeNull();
  });
});

describe("consistencySummary", () => {
  const session = (day: string, minutes: number | null, id = `s${seq++}`): WorkoutSession => ({
    id,
    workoutId: null,
    name: "Treino",
    startedAt: at(day),
    finishedAt: minutes === null ? null : at(day) + minutes * 60_000,
  });

  it("conta os treinos terminados nas semanas, a média por semana e a duração média", () => {
    const summary = consistencySummary(
      [
        session("2026-11-24", 50),
        session("2026-11-18", 60),
        session("2026-09-01", 40), // antes das 12 semanas
        session("2026-11-23", null), // em andamento
      ],
      TODAY,
      12,
    );
    expect(summary).toEqual({ sessions: 2, perWeek: 0.2, averageMinutes: 55 });
  });

  it("conta nova: a média é das semanas desde o primeiro treino terminado", () => {
    const thisWeek = [session("2026-11-23", 50), session("2026-11-24", 50)];
    expect(consistencySummary(thisWeek, TODAY, 12).perWeek).toBe(2);
    // começou no domingo da semana passada: são duas semanas
    expect(consistencySummary([...thisWeek, session("2026-11-22", 50)], TODAY, 12).perWeek).toBe(1.5);
    // o que ficou em andamento não conta como começo
    expect(consistencySummary([...thisWeek, session("2026-10-05", null)], TODAY, 12).perWeek).toBe(2);
  });

  it("sem treinos, a duração média é null", () => {
    expect(consistencySummary([], TODAY, 12)).toEqual({ sessions: 0, perWeek: 0, averageMinutes: null });
  });
});
