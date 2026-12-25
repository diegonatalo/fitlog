import { describe, expect, it } from "vitest";
import {
  DEFAULT_REST_SECONDS,
  MAX_REST_SECONDS,
  MIN_REST_SECONDS,
  clampRest,
  restToResume,
} from "@/lib/rest";

describe("clampRest", () => {
  it("mantém valores dentro do limite", () => {
    expect(clampRest(75)).toBe(75);
  });

  it("arredonda para segundos inteiros", () => {
    expect(clampRest(74.6)).toBe(75);
  });

  it("limita ao mínimo e ao máximo", () => {
    expect(clampRest(0)).toBe(MIN_REST_SECONDS);
    expect(clampRest(-30)).toBe(MIN_REST_SECONDS);
    expect(clampRest(99999)).toBe(MAX_REST_SECONDS);
  });

  it("valores inválidos voltam ao padrão", () => {
    expect(clampRest(Number.NaN)).toBe(DEFAULT_REST_SECONDS);
    expect(clampRest(Infinity)).toBe(DEFAULT_REST_SECONDS);
  });
});

describe("restToResume", () => {
  const now = 1_000_000;

  it("retoma o descanso da última série que ainda não acabou", () => {
    expect(restToResume(now - 30_000, 90, null, now)).toBe(now - 30_000);
    expect(restToResume(now - 90_000, 90, null, now)).toBeNull();
    expect(restToResume(undefined, 90, null, now)).toBeNull();
  });

  it("não retoma o que foi pulado nem uma série com horário no futuro (relógio errado)", () => {
    expect(restToResume(now - 30_000, 90, now - 10_000, now)).toBeNull();
    expect(restToResume(now - 5_000, 90, now - 10_000, now)).toBe(now - 5_000);
    expect(restToResume(now + 60_000, 90, null, now)).toBeNull();
  });
});
