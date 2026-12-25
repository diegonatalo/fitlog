import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppData } from "@/lib/schema";
import { KEPT_DATA_PATH, KEPT_PAGE_ATTRIBUTE, TAB_ID_KEY, pendingSavesKey } from "@/lib/storage";
import type { WorkoutSession, WorkoutSet } from "@/types";

const next = vi.hoisted(() => ({
  pathname: "/app",
  segments: [] as string[],
  router: { push: vi.fn(), replace: vi.fn(), back: vi.fn() },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => next.pathname,
  useSelectedLayoutSegments: () => next.segments,
  useParams: () => ({}),
  useRouter: () => next.router,
  useSearchParams: () => new URLSearchParams(),
}));

/** Sem sinal: nenhum salvamento chega ao servidor. */
vi.mock("@/lib/data/actions", () => {
  const offline = () => Promise.reject(new Error("sem sinal"));
  return { saveSession: offline, saveSet: offline };
});
vi.mock("@/lib/auth-client", () => ({ authClient: {} }));

import { Providers } from "@/components/providers";

const workout = { id: "w1", name: "Push", exerciseIds: ["ex-supino-reto"], createdAt: 1 };
const session: WorkoutSession = { id: "s1", workoutId: "w1", name: "Push", startedAt: 1, finishedAt: null };
const set = (id: string, load: number, createdAt: number): WorkoutSet => ({
  id,
  exerciseId: "ex-supino-reto",
  sessionId: "s1",
  equipment: "barbell",
  loadType: "weight",
  load,
  reps: 10,
  createdAt,
});

/** Os dados da tela do início, guardada antes de o treino começar. */
const OLD: AppData = {
  sets: [],
  workouts: [workout],
  sessions: [],
  cardioSessions: [],
  cardioProfile: null,
  healthConsentAt: null,
  schedule: { days: [], rules: [] },
  restSeconds: 90,
};

const account = { id: "ana", name: "Ana", email: "ana@exemplo.com" };

/** Os dados guardados com as telas (o que o servidor aceitou). */
const keepData = (data: AppData) => {
  const match = async (path: string) =>
    path === KEPT_DATA_PATH ? new Response(JSON.stringify({ owner: "ana", data })) : undefined;
  vi.stubGlobal("caches", { has: async () => true, open: async () => ({ match, put: async () => {} }), delete: async () => true });
};

const keepPending = (ops: unknown[]) => {
  sessionStorage.setItem(TAB_ID_KEY, "antes");
  localStorage.setItem(pendingSavesKey("antes"), JSON.stringify({ owner: "ana", ops }));
};

const open = async (pathname: string) => {
  next.pathname = pathname;
  document.documentElement.setAttribute(KEPT_PAGE_ATTRIBUTE, "");
  await act(async () => {
    render(
      <Providers initialData={OLD} account={account}>
        <p>tela do início</p>
      </Providers>,
    );
  });
};

beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

describe("reabrir o app sem sinal no meio do treino", () => {
  it("continua o treino, com as séries salvas e as que ainda estão na fila", async () => {
    keepData({ ...OLD, sessions: [session], sets: [set("a", 60, 2)] });
    keepPending([{ method: "saveSet", args: [set("b", 62.5, 3)] }]);
    await open("/app/sessao/s1");
    expect(await screen.findByRole("button", { name: "Editar série 2" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Editar série/ })).toHaveLength(2);
    expect(screen.queryByText("tela do início")).not.toBeInTheDocument();
    expect(next.router.replace).not.toHaveBeenCalled();
  });

  it("um treino começado já sem sinal, que só existe na fila, também continua", async () => {
    keepData(OLD);
    keepPending([
      { method: "saveSession", args: [session] },
      { method: "saveSet", args: [set("a", 60, 2)] },
    ]);
    await open("/app/sessao/s1");
    expect(await screen.findByRole("button", { name: "Editar série 1" })).toBeInTheDocument();
    expect(next.router.replace).not.toHaveBeenCalled();
  });

  it("um treino que não está no aparelho volta ao início", async () => {
    keepData(OLD);
    await open("/app/sessao/s1");
    await waitFor(() => expect(next.router.replace).toHaveBeenCalledWith("/app"));
  });

  it("as outras telas seguem com o Next", async () => {
    keepData(OLD);
    await open("/app/treinos");
    expect(await screen.findByText("tela do início")).toBeInTheDocument();
  });
});

describe("terminar o treino sem sinal", () => {
  it("troca o endereço sem pedir a tela ao servidor", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const replaceState = vi.spyOn(window.history, "replaceState").mockImplementation(() => {});
    keepData({ ...OLD, sessions: [session], sets: [set("a", 60, 2)] });
    await open("/app/sessao/s1");
    act(() => screen.getAllByRole("button", { name: "Finalizar treino" })[0].click());
    expect(replaceState).toHaveBeenCalledWith(null, "", "/app/historico/s1");
    expect(next.router.replace).not.toHaveBeenCalled();
  });
});
