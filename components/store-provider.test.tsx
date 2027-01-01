import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppData } from "@/lib/schema";
import type { CardioProfile } from "@/types";

/*
 * A fila da tela e as ações do servidor de verdade, com a conta num banco de mentira que só
 * guarda os ajustes: o que fica salvo depois de um período sem sinal.
 */

const account = { id: "ana", name: "Ana", email: "ana@exemplo.com" };

const server = vi.hoisted(() => ({
  online: true,
  signedIn: true,
  settings: {} as { healthConsentAt: Date | null; cardioProfile: unknown; schedule: unknown },
}));

vi.mock("@/lib/session", () => ({
  getCurrentUser: async () => {
    if (!server.online) throw new TypeError("sem sinal");
    return server.signedIn ? { id: "ana", name: "Ana", email: "ana@exemplo.com" } : null;
  },
}));
vi.mock("@/lib/account-rate-limit", () => ({ consumeRateLimit: async () => true }));
vi.mock("@/lib/data/deleted-records", () => ({ pruneDeletedRecords: async () => {}, capDeletedRecords: async () => {} }));
vi.mock("@/lib/db", async () => {
  const { userSettings } = await import("@/lib/db/schema");
  /** Uma consulta do Drizzle: qualquer passo devolve ela mesma, e esperar por ela dá as linhas. */
  const query = (rows: unknown[]): unknown =>
    new Proxy({}, { get: (_, step, self) => (step === "then" ? (done: (rows: unknown[]) => void) => done(rows) : () => self) });
  const tx = {
    select: () => ({ from: (table: unknown) => query(table === userSettings ? [{ ...server.settings }] : []) }),
    insert: () => query([]),
    delete: () => query([]),
    update: (table: unknown) => ({
      set: (values: object) => {
        if (table === userSettings) Object.assign(server.settings, values);
        return query([]);
      },
    }),
  };
  return { db: { transaction: (run: (t: typeof tx) => unknown) => run(tx) } };
});

import { StoreProvider } from "@/components/store-provider";
import { useStore } from "@/hooks/use-store";
import type { Store } from "@/hooks/use-workout-store";

const EMPTY: AppData = {
  sets: [],
  workouts: [],
  sessions: [],
  cardioSessions: [],
  cardioProfile: null,
  healthConsentAt: null,
  schedule: { days: [], rules: [] },
  restSeconds: 90,
};
const PROFILE: CardioProfile = { weightKg: 80, age: 30, sex: "male" };
const at = (time: string) => new Date(`2026-12-10T${time}:00Z`);

let store: Store;
const Probe = () => {
  // eslint-disable-next-line react-hooks/globals
  store = useStore();
  return null;
};

const open = (data: Partial<AppData> = {}) =>
  act(async () => {
    render(
      <StoreProvider initialData={{ ...EMPTY, ...data }} account={account}>
        <Probe />
      </StoreProvider>,
    );
  });

/** O que a pessoa faz na tela a esta hora. */
const doAt = (time: string, run: () => void) =>
  act(async () => {
    vi.setSystemTime(at(time));
    run();
  });

const reconnectAt = async (time: string) => {
  await doAt(time, () => {
    server.online = true;
    window.dispatchEvent(new Event("online"));
  });
  await vi.waitFor(() => expect(store.saving).toBe(false));
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.spyOn(console, "error").mockImplementation(() => {});
  server.online = false;
  server.signedIn = true;
  server.settings = { healthConsentAt: null, cardioProfile: null, schedule: { days: [], rules: [] } };
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

describe("a autorização dos dados de saúde dada sem sinal", () => {
  it.each([
    ["retirar a autorização", () => store.revokeHealthConsent()],
    ["apagar todos os dados", () => store.clearAll()],
  ])("%s no mesmo período apaga o perfil e a autorização no servidor", async (_, erase) => {
    await open();
    await doAt("10:00", () => store.giveHealthConsent());
    await doAt("10:02", () => store.saveCardioProfile(PROFILE));
    await doAt("10:10", erase);
    expect(store).toMatchObject({ healthConsentAt: null, cardioProfile: null });

    await reconnectAt("12:00");
    expect(server.settings).toMatchObject({ healthConsentAt: null, cardioProfile: null });
    expect(store.syncInvalid).toBe(false);
  });

  it("retirar e autorizar de novo mantém a autorização nova, com a hora em que foi dada", async () => {
    server.settings = { ...server.settings, healthConsentAt: at("08:00"), cardioProfile: PROFILE };
    await open({ healthConsentAt: at("08:00").getTime(), cardioProfile: PROFILE });
    await doAt("10:00", () => store.revokeHealthConsent());
    await doAt("10:10", () => store.giveHealthConsent());
    await doAt("10:12", () => store.saveCardioProfile({ ...PROFILE, weightKg: 78 }));

    await reconnectAt("12:00");
    expect(server.settings).toMatchObject({ healthConsentAt: at("10:10"), cardioProfile: { weightKg: 78 } });
    expect(store.syncInvalid).toBe(false);
  });

  it("autorizar de novo depois de mudar de ideia também vale", async () => {
    await open();
    await doAt("10:00", () => store.giveHealthConsent());
    await doAt("10:05", () => store.revokeHealthConsent());
    await doAt("10:10", () => store.giveHealthConsent());
    await reconnectAt("12:00");
    expect(server.settings.healthConsentAt).toEqual(at("10:10"));
  });
});

describe("uma mudança recusada porque a sessão acabou", () => {
  const stored = () =>
    Object.keys(localStorage)
      .filter((key) => key.startsWith("fitlog:pending-saves:v1"))
      .map((key) => localStorage.getItem(key))
      .join();

  it("continua na tela e na fila, e vai ao servidor quando a pessoa entra de novo", async () => {
    server.online = true;
    server.signedIn = false;
    await open();
    await doAt("10:00", () => store.giveHealthConsent());
    await doAt("10:01", () => store.saveCardioProfile(PROFILE));
    await vi.waitFor(() => expect(store.syncFailure).toBe("signed-out"));
    expect(store).toMatchObject({ saving: true, cardioProfile: PROFILE });
    expect(stored()).toContain('"weightKg":80');
    expect(server.settings.cardioProfile).toBeNull();

    server.signedIn = true;
    await doAt("10:05", () => store.retrySync());
    await vi.waitFor(() => expect(store.saving).toBe(false));
    expect(server.settings).toMatchObject({ healthConsentAt: at("10:00"), cardioProfile: PROFILE });
    expect(stored()).toBe("");
  });
});
