import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatClock,
  formatDate,
  formatDuration,
  formatLoad,
  formatSet,
  formatNumber,
  loadParts,
  relativeDay,
} from "@/lib/format";
import { loadTypeMeta, muscleLabel } from "@/types";

describe("relativeDay", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 15, 10, 0, 0));
  });
  afterEach(() => vi.useRealTimers());

  const daysAgo = (n: number, hour = 22) => new Date(2026, 5, 15 - n, hour).getTime();

  it("diferencia hoje e ontem pelo calendário, não pelas 24 horas", () => {
    expect(relativeDay(daysAgo(0, 1))).toBe("Hoje");
    expect(relativeDay(daysAgo(1, 23))).toBe("Ontem");
  });

  it("conta dias atrás até uma semana", () => {
    expect(relativeDay(daysAgo(2))).toBe("2 dias atrás");
    expect(relativeDay(daysAgo(6))).toBe("6 dias atrás");
  });

  it("depois de uma semana mostra a data", () => {
    expect(relativeDay(daysAgo(7))).not.toMatch(/atrás|Hoje|Ontem/);
  });

  it("uma data à frente, de um aparelho com o relógio adiantado, aparece por extenso", () => {
    expect(relativeDay(daysAgo(-1, 1))).toBe("16 de jun.");
    expect(relativeDay(daysAgo(0, 23))).toBe("Hoje");
  });
});

describe("formatDate", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 2, 10));
  });
  afterEach(() => vi.useRealTimers());

  it("diz o ano só quando não é o atual, inclusive na virada", () => {
    expect(formatDate(new Date(2026, 0, 1, 0, 0).getTime())).not.toMatch(/20/);
    expect(formatDate(new Date(2025, 11, 31, 23, 59).getTime())).toMatch(/31 de dez.*2025/);
    expect(relativeDay(new Date(2025, 2, 12).getTime())).toMatch(/12 de mar.*2025/);
  });
});

describe("formatNumber", () => {
  it("usa vírgula decimal e ponto de milhar", () => {
    expect(formatNumber(80.5)).toBe("80,5");
    expect(formatNumber(1234)).toBe("1.234");
  });
});

describe("formatDuration", () => {
  const minutes = (n: number) => n * 60_000;

  it.each([
    [0, "1 min"],
    [minutes(1), "1 min"],
    [minutes(45), "45 min"],
    [minutes(60), "1h"],
    [minutes(95), "1h 35min"],
  ])("%s ms vira %s", (ms, text) => {
    expect(formatDuration(0, ms)).toBe(text);
  });
});

describe("formatClock", () => {
  it.each([
    [0, "00:00"],
    [75, "01:15"],
    [3599, "59:59"],
    [3600, "1:00:00"],
    [3725, "1:02:05"],
    [-10, "00:00"],
    [59.9, "00:59"],
  ])("%s s vira %s", (seconds, text) => {
    expect(formatClock(seconds)).toBe(text);
  });
});

describe("carga", () => {
  it("loadParts separa valor e unidade", () => {
    expect(loadParts("weight", 40)).toEqual({ value: "40", unit: "kg" });
    expect(loadParts("plates", 7)).toEqual({ value: "7", unit: "placas" });
    expect(loadParts("time", 20)).toEqual({ value: "20", unit: "min" });
  });

  it("peso corporal mostra a carga extra com sinal", () => {
    expect(loadParts("bodyweight", 0)).toEqual({ value: "0", unit: "corporal" });
    expect(loadParts("bodyweight", 5)).toEqual({ value: "+5", unit: "kg" });
  });

  it("escreve a carga com vírgula decimal e ponto de milhar", () => {
    expect(loadParts("weight", 62.5)).toEqual({ value: "62,5", unit: "kg" });
    expect(loadParts("weight", 1000)).toEqual({ value: "1.000", unit: "kg" });
    expect(loadParts("bodyweight", 2.5)).toEqual({ value: "+2,5", unit: "kg" });
    expect(formatSet({ loadType: "weight", load: 62.5, reps: 10 })).toBe("62,5 kg × 10");
  });

  it("formatLoad junta valor e unidade", () => {
    expect(formatLoad("weight", 42.5)).toBe("42,5 kg");
  });

  it("formatSet inclui as repetições, exceto em exercícios de tempo", () => {
    expect(formatSet({ loadType: "weight", load: 40, reps: 12 })).toBe("40 kg × 12");
    expect(formatSet({ loadType: "time", load: 20, reps: 1 })).toBe("20 min");
    expect(formatSet({ loadType: "time", load: 0.75, reps: 1 })).toBe("0:45 min");
    expect(formatSet({ loadType: "time", load: 1 + 5 / 60, reps: 1 })).toBe("1:05 min");
  });
});

describe("metadados de tipos", () => {
  it("loadTypeMeta cai em peso para um tipo desconhecido", () => {
    expect(loadTypeMeta("nada" as never).value).toBe("weight");
  });

  it("só o exercício de tempo não tem repetições e só o corporal aceita carga zero", () => {
    expect(loadTypeMeta("time").hasReps).toBe(false);
    expect(loadTypeMeta("weight").hasReps).toBe(true);
    expect(loadTypeMeta("bodyweight").allowZero).toBe(true);
    expect(loadTypeMeta("weight").allowZero).toBe(false);
  });

  it("muscleLabel traduz o grupo e cai em Outro", () => {
    expect(muscleLabel("chest")).toBe("Peito");
    expect(muscleLabel("nada" as never)).toBe("Outro");
  });
});
