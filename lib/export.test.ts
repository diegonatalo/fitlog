import { describe, expect, it } from "vitest";
import { buildExport, exportFileName } from "@/lib/export";
import type { AppData } from "@/lib/schema";

const data: AppData = {
  sets: [{ id: "s1", exerciseId: "supino-reto", loadType: "weight", load: 40, reps: 10, createdAt: 0, note: "boa" }],
  workouts: [{ id: "w1", name: "Push", exerciseIds: ["supino-reto"], createdAt: 0 }],
  sessions: [{ id: "x1", workoutId: "w1", name: "Push", startedAt: 0, finishedAt: null, note: "leve" }],
  cardioSessions: [{ id: "c1", createdAt: 0, speedKmh: 6, inclinePct: 2, minutes: 30, weightKg: 70, kcal: 200, avgHr: 130 }],
  cardioProfile: { weightKg: 70, age: 30, sex: "female" },
  healthConsentAt: 0,
  schedule: { days: [], rules: [] },
  restSeconds: 90,
};

describe("buildExport", () => {
  it("leva a conta e todos os dados, com as datas em ISO", () => {
    const out = buildExport({ id: "u1", name: "Ana", email: "ana@exemplo.com" }, data, Date.UTC(2026, 11, 10));
    expect(out.exportedAt).toBe("2026-12-10T00:00:00.000Z");
    expect(out.account).toEqual({ name: "Ana", email: "ana@exemplo.com" });
    // o id interno da conta não vai para o arquivo
    expect(JSON.stringify(out)).not.toContain("u1");
    expect(out.healthConsentAt).toBe("1970-01-01T00:00:00.000Z");
    expect(out.cardioProfile).toEqual(data.cardioProfile);
    expect(out.sets[0]).toMatchObject({ load: 40, reps: 10, note: "boa", createdAt: "1970-01-01T00:00:00.000Z" });
    expect(out.sessions[0]).toMatchObject({ note: "leve", finishedAt: null });
    expect(out.cardioSessions[0]).toMatchObject({ kcal: 200, avgHr: 130 });
    expect(out.workouts).toHaveLength(1);
  });

  it("a reabertura de um treino também sai em ISO, só quando houve", () => {
    const [session] = data.sessions;
    const account = { id: "u1", name: "Ana", email: "a@b.c" };
    expect(buildExport(account, data).sessions[0]).not.toHaveProperty("reopenedAt");
    const reopened = { ...data, sessions: [{ ...session, reopenedAt: 0 }] };
    expect(buildExport(account, reopened).sessions[0]).toMatchObject({ reopenedAt: "1970-01-01T00:00:00.000Z" });
  });

  it("sem consentimento, a data sai como null", () => {
    const out = buildExport({ id: "u1", name: "Ana", email: "a@b.c" }, { ...data, healthConsentAt: null });
    expect(out.healthConsentAt).toBeNull();
  });
});

describe("exportFileName", () => {
  it("usa a data local", () => {
    expect(exportFileName(new Date(2026, 0, 5))).toBe("fitlog-meus-dados-2026-01-05.json");
  });
});
