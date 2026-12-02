import { describe, expect, it } from "vitest";
import { PENDING_SAVES_KEY, TAB_ID_KEY, THEME_KEY, pendingSavesKey, pendingSavesTab, uid } from "@/lib/storage";

describe("chaves", () => {
  it("seguem o formato <projeto>:<nome>:v1", () => {
    for (const key of [THEME_KEY, PENDING_SAVES_KEY, TAB_ID_KEY]) expect(key).toMatch(/^fitlog:[a-z-]+:v1$/);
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
