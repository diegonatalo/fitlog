import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearAppCache } from "@/hooks/use-app-cache";
import { keepFresh, keepSaved, openAppData } from "@/hooks/use-app-data";
import type { AppData } from "@/lib/schema";
import { APP_CACHE_NAME, KEPT_DATA_PATH, KEPT_PAGE_ATTRIBUTE } from "@/lib/storage";
import type { WorkoutSession } from "@/types";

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

const session: WorkoutSession = { id: "s1", workoutId: null, name: "Push", startedAt: 1, finishedAt: null };

/** Caches do navegador na memória. Apagado, um cache já aberto continua valendo só para quem o abriu. */
const memoryCaches = () => {
  const stores = new Map<string, Map<string, string>>();
  return {
    stores,
    has: async (name: string) => stores.has(name),
    delete: async (name: string) => stores.delete(name),
    open: async (name: string) => {
      const store = stores.get(name) ?? new Map<string, string>();
      stores.set(name, store);
      return {
        match: async (path: string) => (store.has(path) ? new Response(store.get(path)) : undefined),
        put: async (path: string, response: Response) => void store.set(path, await response.text()),
        delete: async (path: string) => store.delete(path),
      };
    },
  };
};

let caches: ReturnType<typeof memoryCaches>;

beforeEach(() => {
  caches = memoryCaches();
  vi.stubGlobal("caches", caches);
});
afterEach(() => vi.unstubAllGlobals());

/** Espera a gravação dos dados, que segue em segundo plano. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

const openFromServer = async (owner: string, data: AppData) => {
  const opened = await openAppData(owner, data);
  await settled();
  expect(opened.fromCopy).toBe(false);
  return opened.data;
};

/** A tela é uma cópia do service worker, com os dados de quando foi guardada. */
const openCopy = async (owner: string, old: AppData) => {
  document.documentElement.setAttribute(KEPT_PAGE_ATTRIBUTE, "");
  const opened = await openAppData(owner, old);
  expect(opened.fromCopy).toBe(true);
  return opened.data;
};

describe("dados para abrir sem sinal", () => {
  it("a cópia da tela abre com o que foi salvo depois dela", async () => {
    await openFromServer("ana", EMPTY);
    await keepSaved("ana", { method: "saveSession", args: [session] });
    expect(await openCopy("ana", EMPTY)).toEqual({ ...EMPTY, sessions: [session] });
  });

  it("a tela que vem do servidor vale mais que os dados guardados, e os troca", async () => {
    await openFromServer("ana", { ...EMPTY, sessions: [session] });
    expect(await openFromServer("ana", EMPTY)).toEqual(EMPTY);
    expect(await openCopy("ana", { ...EMPTY, restSeconds: 60 })).toEqual(EMPTY);
  });

  it("a marca da cópia vale só para a página carregada", async () => {
    await openFromServer("ana", EMPTY);
    await openCopy("ana", EMPTY);
    expect(await openFromServer("ana", { ...EMPTY, restSeconds: 60 })).toMatchObject({ restSeconds: 60 });
  });

  it("os dados de outra conta não aparecem nem recebem mudanças", async () => {
    await openFromServer("ana", { ...EMPTY, sessions: [session] });
    await keepSaved("bia", { method: "saveRestSeconds", args: [30] });
    expect(await openCopy("bia", EMPTY)).toEqual(EMPTY);
    expect(await openCopy("ana", EMPTY)).toEqual({ ...EMPTY, sessions: [session] });
  });

  it("sem cache no navegador, ou com ele estragado, valem os dados da tela", async () => {
    caches.stores.set(APP_CACHE_NAME, new Map([[KEPT_DATA_PATH, "{"]]));
    expect(await openCopy("ana", EMPTY)).toEqual(EMPTY);
    vi.unstubAllGlobals();
    expect(await openCopy("ana", EMPTY)).toEqual(EMPTY);
    await keepSaved("ana", { method: "saveSession", args: [session] });
  });
});

describe("dados relidos do servidor com o app aberto", () => {
  it("trocam os guardados da conta, e só os dela", async () => {
    await openFromServer("ana", EMPTY);
    await keepFresh("bia", { ...EMPTY, restSeconds: 30 });
    expect(await openCopy("ana", EMPTY)).toEqual(EMPTY);
    await keepFresh("ana", { ...EMPTY, sessions: [session] });
    expect(await openCopy("ana", EMPTY)).toEqual({ ...EMPTY, sessions: [session] });
  });

  it("não trazem de volta uma cópia apagada", async () => {
    await openFromServer("ana", EMPTY);
    await clearAppCache();
    await keepFresh("ana", EMPTY);
    expect(caches.stores.size).toBe(0);
  });
});

describe("depois de apagar as telas guardadas", () => {
  it("uma mudança salva depois não traz os dados de volta", async () => {
    await openFromServer("ana", { ...EMPTY, sessions: [session] });
    await clearAppCache();
    await keepSaved("ana", { method: "saveRestSeconds", args: [30] });
    expect(caches.stores.size).toBe(0);
    expect(await openCopy("ana", EMPTY)).toEqual(EMPTY);
  });

  it("nem uma gravação que já estava a caminho", async () => {
    void openAppData("ana", { ...EMPTY, sessions: [session] });
    void keepSaved("ana", { method: "saveRestSeconds", args: [30] });
    await clearAppCache();
    await settled();
    expect(caches.stores.size).toBe(0);
  });
});
