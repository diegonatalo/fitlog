import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  APP_CACHE_NAME,
  PENDING_SAVES_KEY,
  REST_SKIPPED_KEY,
  TAB_ID_KEY,
  THEME_KEY,
  WORKOUT_DRAFT_KEY,
  pendingSavesKey,
  pendingSavesTab,
  uid,
} from "@/lib/storage";

describe("chaves", () => {
  it("seguem o formato <projeto>:<nome>:v1", () => {
    for (const key of [THEME_KEY, PENDING_SAVES_KEY, TAB_ID_KEY, WORKOUT_DRAFT_KEY, REST_SKIPPED_KEY]) {
      expect(key).toMatch(/^fitlog:[a-z-]+:v1$/);
    }
  });
});

describe("cache das telas do app", () => {
  it("tem o mesmo nome no service worker, para sair da conta apagar o cache certo", () => {
    const sw = readFileSync(join(process.cwd(), "public", "sw.js"), "utf8");
    expect(sw).toContain(`const APP_CACHE = "${APP_CACHE_NAME}";`);
  });
});

describe("fila por aba", () => {
  it("cada aba tem a sua chave, e a chave diz de qual aba é", () => {
    expect(pendingSavesKey("abc")).toBe("fitlog:pending-saves:v1:abc");
    expect(pendingSavesTab(pendingSavesKey("abc"))).toBe("abc");
  });

  it("reconhece a chave única das versões antigas", () => {
    expect(pendingSavesTab("fitlog:pending-saves:v1")).toBe("");
    expect(pendingSavesKey("")).toBe("fitlog:pending-saves:v1");
  });

  it("ignora o que não é da fila", () => {
    expect(pendingSavesTab("fitlog:theme:v1")).toBeNull();
    expect(pendingSavesTab("fitlog:pending-saves:v1:")).toBeNull();
    expect(pendingSavesTab("outro:pending-saves:v1:abc")).toBeNull();
  });
});

describe("uid", () => {
  it("gera ids diferentes", () => {
    expect(new Set(Array.from({ length: 50 }, uid)).size).toBe(50);
  });
});
