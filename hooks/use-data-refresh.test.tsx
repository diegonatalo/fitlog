import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDataRefresh } from "@/hooks/use-data-refresh";
import { useWorkoutStore, type Persistence, type Store } from "@/hooks/use-workout-store";
import { REFRESH_EVERY_MS } from "@/lib/account-data";
import type { AppData } from "@/lib/schema";

const readAccountData = vi.hoisted(() => vi.fn());
const clearAppCache = vi.hoisted(() => vi.fn());
vi.mock("@/lib/account-data", async (original) => ({ ...(await original<object>()), readAccountData }));
vi.mock("@/hooks/use-app-cache", async (original) => ({ ...(await original<object>()), clearAppCache }));

import { ConfirmDialog } from "@/components/confirm-dialog";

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

/** O que o servidor tem agora: o descanso que outro aparelho mudou. */
const onServer = (restSeconds: number) => ({ account: { name: "Ana", email: "a@b.c" }, data: { ...EMPTY, restSeconds } });

let store: Store;
let visibility: DocumentVisibilityState;

type Props = { persist?: Partial<Persistence>; fromCopy?: boolean; dialog?: boolean };

const setup = async ({ persist = {}, fromCopy = false }: Props = {}) => {
  const all = new Proxy(persist as Persistence, {
    get: (target, method: keyof Persistence) => target[method] ?? (async () => {}),
  });
  const Page = ({ dialog = false }: Props) => {
    store = useWorkoutStore(EMPTY, all);
    useDataRefresh("ana", store, fromCopy);
    return (
      <>
        <input aria-label="Campo" />
        <button>Abrir</button>
        {dialog && (
          <ConfirmDialog title="?" description="" confirmLabel="Sim" cancelLabel="Não" onConfirm={() => {}} onCancel={() => {}} />
        )}
      </>
    );
  };
  const view = render(<Page />);
  await settle();
  return { showDialog: (dialog: boolean) => act(() => view.rerender(<Page dialog={dialog} />)) };
};

const settle = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

const comeBack = async () => {
  visibility = "hidden";
  document.dispatchEvent(new Event("visibilitychange"));
  visibility = "visible";
  document.dispatchEvent(new Event("visibilitychange"));
  await settle();
};

beforeEach(() => {
  vi.useFakeTimers();
  visibility = "visible";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  readAccountData.mockReset().mockResolvedValue(onServer(120));
  clearAppCache.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("useDataRefresh", () => {
  it("ao voltar para a tela, mostra o que outro aparelho mudou, com um intervalo mínimo entre as leituras", async () => {
    await setup();
    await comeBack();
    expect(readAccountData).not.toHaveBeenCalled();

    await settle(REFRESH_EVERY_MS);
    await comeBack();
    expect(readAccountData).toHaveBeenCalledExactlyOnceWith("ana");
    expect(store.restSeconds).toBe(120);

    await comeBack();
    expect(readAccountData).toHaveBeenCalledOnce();
  });

  it("com uma mudança ainda não salva, espera a fila esvaziar", async () => {
    let answer: (result: "saved") => void = () => {};
    await setup({ persist: { saveRestSeconds: () => new Promise((resolve) => (answer = resolve)) } });
    await settle(REFRESH_EVERY_MS);
    act(() => store.setRestSeconds(150));
    await comeBack();
    expect(readAccountData).not.toHaveBeenCalled();
    await act(async () => answer("saved"));
    await settle();
    expect(readAccountData).toHaveBeenCalledOnce();
  });

  it("o que muda aqui durante a leitura vale mais que ela, que se repete", async () => {
    let arrive = () => {};
    readAccountData.mockImplementationOnce(() => new Promise((resolve) => (arrive = () => resolve(onServer(60)))));
    await setup();
    await settle(REFRESH_EVERY_MS);
    await comeBack();
    act(() => store.setRestSeconds(150));
    await settle();
    readAccountData.mockResolvedValue(onServer(150));
    arrive();
    await settle();
    expect(store.restSeconds).toBe(150);
    expect(readAccountData).toHaveBeenCalledTimes(2);
  });

  it("no meio de um preenchimento, espera a pessoa sair do campo", async () => {
    await setup();
    await settle(REFRESH_EVERY_MS);
    screen.getByLabelText("Campo").focus();
    await comeBack();
    expect(readAccountData).not.toHaveBeenCalled();
    screen.getByLabelText("Campo").blur();
    await settle();
    expect(store.restSeconds).toBe(120);
  });

  it("com um diálogo aberto, espera ele fechar", async () => {
    const { showDialog } = await setup();
    await settle(REFRESH_EVERY_MS);
    screen.getByRole("button", { name: "Abrir" }).focus();
    showDialog(true);
    await comeBack();
    expect(readAccountData).not.toHaveBeenCalled();
    showDialog(false);
    await settle();
    expect(readAccountData).toHaveBeenCalledOnce();
  });

  it("aberto por uma cópia, lê logo; sem resposta, tenta de novo quando a conexão volta", async () => {
    readAccountData.mockResolvedValueOnce(null);
    await setup({ fromCopy: true });
    expect(readAccountData).toHaveBeenCalledOnce();
    expect(store.restSeconds).toBe(90);
    window.dispatchEvent(new Event("online"));
    await settle();
    expect(store.restSeconds).toBe(120);
  });

  it("um treino que não foi apagado por ter mudado em outro aparelho volta para a tela", async () => {
    const session = { id: "s", workoutId: null, name: "Treino livre", startedAt: 1, finishedAt: 2 };
    readAccountData.mockResolvedValue({ ...onServer(90), data: { ...EMPTY, sessions: [session] } });
    await setup({ persist: { deleteSession: async () => "conflict" } });
    act(() => store.removeSession("s"));
    await settle();
    expect(store.sessions).toEqual([session]);
    expect(store.sessionKept).toBe(true);
  });

  it("depois de uma recusa, não troca o que a pessoa ainda tem para copiar", async () => {
    await setup({ persist: { saveRestSeconds: async () => "conflict" } });
    act(() => store.setRestSeconds(150));
    await settle(REFRESH_EVERY_MS);
    await comeBack();
    expect(readAccountData).not.toHaveBeenCalled();
    expect(store.restSeconds).toBe(150);
  });

  it("fora da conta, apaga as telas guardadas e não muda nada", async () => {
    readAccountData.mockResolvedValue("signed-out");
    await setup({ fromCopy: true });
    expect(clearAppCache).toHaveBeenCalled();
    expect(store.restSeconds).toBe(90);
  });
});
