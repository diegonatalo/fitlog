import { describe, expect, it } from "vitest";
import { checkSet, durationText, parseDuration, parseSetInput } from "@/lib/set-input";
import { loadTypeMeta } from "@/types";

const weight = loadTypeMeta("weight");
const bodyweight = loadTypeMeta("bodyweight");
const time = loadTypeMeta("time");

describe("parseSetInput", () => {
  it("lê carga e repetições válidas", () => {
    expect(parseSetInput("60", "10", weight)).toEqual({ load: 60, reps: 10, valid: true, tooBig: false });
    expect(parseSetInput("22.5", "8", weight)).toEqual({ load: 22.5, reps: 8, valid: true, tooBig: false });
  });

  it("recusa carga vazia, zero ou negativa quando o tipo não aceita zero", () => {
    expect(parseSetInput("", "10", weight).valid).toBe(false);
    expect(parseSetInput("0", "10", weight).valid).toBe(false);
    expect(parseSetInput("-5", "10", weight).valid).toBe(false);
  });

  it("aceita carga zero no peso corporal, mas não negativa", () => {
    expect(parseSetInput("0", "12", bodyweight).valid).toBe(true);
    expect(parseSetInput("-1", "12", bodyweight).valid).toBe(false);
  });

  it("recusa repetições vazias ou zero", () => {
    expect(parseSetInput("60", "", weight).valid).toBe(false);
    expect(parseSetInput("60", "0", weight).valid).toBe(false);
  });

  it("em exercícios por tempo, ignora as repetições e conta 1", () => {
    expect(parseSetInput("20", "", time)).toEqual({ load: 20, reps: 1, valid: true, tooBig: false });
  });
});

describe("tetos da série", () => {
  it("recusa carga e repetições acima do teto e avisa", () => {
    expect(parseSetInput("2000", "1000", weight)).toMatchObject({ valid: true, tooBig: false });
    expect(parseSetInput("2000.5", "10", weight)).toMatchObject({ valid: false, tooBig: true });
    expect(parseSetInput("60", "1001", weight)).toMatchObject({ valid: false, tooBig: true });
    expect(parseSetInput("60", "99999999999", weight)).toMatchObject({ valid: false, tooBig: true });
  });

  it("no exercício por tempo, o teto é de 180 minutos", () => {
    expect(parseSetInput("180:", "", time).valid).toBe(true);
    expect(parseSetInput("180:1", "", time)).toMatchObject({ valid: false, tooBig: true });
    expect(checkSet(180, 1, time).valid).toBe(true);
    expect(checkSet(181, 1, time)).toEqual({ valid: false, tooBig: true });
  });
});

describe("minutos e segundos", () => {
  it("45 segundos se escrevem no campo de segundos", () => {
    expect(parseSetInput(":45", "", time)).toEqual({ load: 0.75, reps: 1, valid: true, tooBig: false });
    expect(parseSetInput("1:30", "", time).load).toBe(1.5);
    expect(parseSetInput(":90", "", time).load).toBe(1.5);
  });

  it("os dois vazios, ou zero, não valem", () => {
    expect(parseSetInput("", "", time).valid).toBe(false);
    expect(parseSetInput(":", "", time).valid).toBe(false);
    expect(parseSetInput("0:0", "", time).valid).toBe(false);
  });

  it("o tempo salvo volta igual para os campos", () => {
    expect(durationText(20)).toBe("20:");
    expect(durationText(0.75)).toBe("0:45");
    for (const minutes of [20, 0.75, 1.5, 1 + 20 / 60]) expect(parseDuration(durationText(minutes))).toBe(minutes);
  });
});

describe("checkSet", () => {
  it("aplica a mesma regra que parseSetInput, já em número", () => {
    expect(checkSet(60, 10, weight)).toEqual({ valid: true, tooBig: false });
    expect(checkSet(0, 10, weight).valid).toBe(false);
    expect(checkSet(0, 10, bodyweight).valid).toBe(true);
    expect(checkSet(60, 8.5, weight).valid).toBe(false);
    expect(checkSet(5000, 1, weight)).toEqual({ valid: false, tooBig: true });
    expect(checkSet(30, 1, time).valid).toBe(true);
  });
});
