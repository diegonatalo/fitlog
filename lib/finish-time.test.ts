import { describe, expect, it } from "vitest";
import { REOPEN_WINDOW_MS, canReopen, readFinishTime, toTimeInput } from "@/lib/finish-time";

const START = new Date(2026, 11, 24, 23, 10, 30).getTime();
const NOW = new Date(2026, 11, 25, 9, 0).getTime();

describe("canReopen", () => {
  it("só uma sessão terminada há menos de um dia", () => {
    expect(canReopen({ finishedAt: null }, NOW)).toBe(false);
    expect(canReopen({ finishedAt: NOW - 60_000 }, NOW)).toBe(true);
    expect(canReopen({ finishedAt: NOW - REOPEN_WINDOW_MS }, NOW)).toBe(false);
  });
});

describe("readFinishTime", () => {
  it("lê o horário local, inclusive depois da meia-noite", () => {
    expect(toTimeInput(START)).toBe("2026-12-24T23:10");
    expect(readFinishTime("2026-12-25T00:05", START, NOW)).toEqual({ at: new Date(2026, 11, 25, 0, 5).getTime() });
  });

  it("o minuto do início vale como o início", () => {
    expect(readFinishTime("2026-12-24T23:10", START, NOW)).toEqual({ at: START });
  });

  it("recusa antes do início, no futuro ou vazio", () => {
    expect(readFinishTime("2026-12-24T23:09", START, NOW)).toEqual({
      error: "O término não pode ser antes do início (23:10).",
    });
    expect(readFinishTime("2026-12-25T09:01", START, NOW)).toEqual({ error: "O término não pode ser no futuro." });
    expect(readFinishTime("", START, NOW)).toEqual({ error: "Informe o dia e a hora do término." });
  });
});
