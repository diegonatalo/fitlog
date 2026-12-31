import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOTE_DELAY_MS, SAVE_PENDING_MS, useWorkoutStore, type PendingStorage, type Persistence } from "@/hooks/use-workout-store";
import type { SaveResult } from "@/lib/merge";
import type { PendingOp } from "@/lib/pending-saves";
import type { AppData } from "@/lib/schema";
import { APP_CACHE_NAME } from "@/lib/storage";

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

const mockPersistence = (): Persistence => ({
  saveSet: vi.fn(async () => {}),
  deleteSet: vi.fn(async () => {}),
  saveWorkout: vi.fn(async () => {}),
  deleteWorkout: vi.fn(async () => {}),
  saveSession: vi.fn(async () => {}),
  deleteSession: vi.fn(async () => {}),
  saveCardioSession: vi.fn(async () => {}),
  deleteCardioSession: vi.fn(async () => {}),
  saveSchedule: vi.fn(async () => {}),
  saveCardioProfile: vi.fn(async () => {}),
  saveRestSeconds: vi.fn(async () => {}),
  giveHealthConsent: vi.fn(async () => {}),
  revokeHealthConsent: vi.fn(async () => {}),
  clearAllData: vi.fn(async () => {}),
});

/** Espera a fila de salvamentos esvaziar (as mudanças vão ao banco uma de cada vez). */
const flush = () =>
  act(async () => {
    for (let tick = 0; tick < 50; tick += 1) await Promise.resolve();
  });

const setup = (initial: Partial<AppData> = {}) => {
  const persist = mockPersistence();
  const { result } = renderHook(() => useWorkoutStore({ ...EMPTY, ...initial }, persist));
  return { store: result, persist };
};

afterEach(() => vi.restoreAllMocks());

describe("useWorkoutStore: dados iniciais", () => {
  it("começa com o que veio do servidor", async () => {
    const workout = { id: "w", name: "Push", exerciseIds: [], createdAt: 1 };
    const { store } = setup({ workouts: [workout], restSeconds: 120 });
    expect(store.current.workouts).toEqual([workout]);
    expect(store.current.restSeconds).toBe(120);
    expect(store.current.syncError).toBe(false);
  });
});

describe("useWorkoutStore: séries", () => {
  it("registra a série mais nova primeiro e salva cada uma", async () => {
    const { store, persist } = setup();
    act(() => {
      store.current.addSet("supino-reto", "barbell", "weight", 40, 10);
    });
    act(() => {
      store.current.addSet("supino-reto", "barbell", "weight", 50, 8);
    });
    expect(store.current.sets.map((s) => s.load)).toEqual([50, 40]);
    await flush();
    expect(persist.saveSet).toHaveBeenCalledTimes(2);
    await flush();
    expect(persist.saveSet).toHaveBeenLastCalledWith(store.current.sets[0]);
    expect(store.current.setsByExercise.get("supino-reto")?.map((s) => s.load)).toEqual([50, 40]);
  });

  it("editar carga e repetições mantém a anotação; anotação vazia é removida", async () => {
    const { store, persist } = setup();
    let id = "";
    act(() => {
      id = store.current.addSet("supino-reto", "barbell", "weight", 40, 10).id;
    });
    act(() => store.current.updateSet(id, { note: "  pegada fechada  " }));
    expect(store.current.sets[0].note).toBe("pegada fechada");
    act(() => store.current.updateSet(id, { load: 45 }));
    expect(store.current.sets[0]).toMatchObject({ load: 45, note: "pegada fechada" });
    await flush();
    expect(persist.saveSet).toHaveBeenLastCalledWith(
      expect.objectContaining({ id, load: 45, note: "pegada fechada" }),
      expect.objectContaining({ id, load: 40, note: "pegada fechada" }),
    );
    act(() => store.current.updateSet(id, { note: "   " }));
    expect(store.current.sets[0].note).toBeUndefined();
  });

  it("editar uma série que não existe não salva nada", async () => {
    const { store, persist } = setup();
    act(() => store.current.updateSet("nao-existe", { load: 10 }));
    await flush();
    expect(persist.saveSet).not.toHaveBeenCalled();
  });

  it("remove uma série", async () => {
    const { store, persist } = setup();
    let id = "";
    act(() => {
      id = store.current.addSet("supino-reto", "barbell", "weight", 40, 10).id;
    });
    act(() => store.current.removeSet(id));
    expect(store.current.sets).toEqual([]);
    await flush();
    expect(persist.deleteSet).toHaveBeenCalledWith(id);
  });
});

describe("useWorkoutStore: treinos", () => {
  it("não cria treino sem nome e limpa espaços do nome", async () => {
    const { store, persist } = setup();
    act(() => {
      store.current.addWorkout("   ", []);
    });
    expect(store.current.workouts).toHaveLength(0);
    await flush();
    expect(persist.saveWorkout).not.toHaveBeenCalled();
    act(() => {
      store.current.addWorkout("  Peito  ", ["supino-reto"]);
    });
    expect(store.current.workouts[0]).toMatchObject({ name: "Peito", exerciseIds: ["supino-reto"] });
    await flush();
    expect(persist.saveWorkout).toHaveBeenCalledWith(store.current.workouts[0]);
  });

  it("renomear para vazio mantém o nome antigo", async () => {
    const { store, persist } = setup();
    act(() => {
      store.current.addWorkout("Peito", []);
    });
    const id = store.current.workouts[0].id;
    act(() => store.current.updateWorkout(id, { name: "  " }));
    expect(store.current.workouts[0].name).toBe("Peito");
    act(() => store.current.updateWorkout(id, { name: "Peito e tríceps " }));
    expect(store.current.workouts[0].name).toBe("Peito e tríceps");
    await flush();
    expect(persist.saveWorkout).toHaveBeenLastCalledWith(
      expect.objectContaining({ id, name: "Peito e tríceps" }),
      expect.objectContaining({ id, name: "Peito" }),
    );
  });

  it("o que o formulário mostrava é a base da mudança, mesmo com o treino já atualizado aqui", async () => {
    const workout = { id: "w", name: "Peito", exerciseIds: ["a", "b"], createdAt: 1 };
    const { store, persist } = setup({ workouts: [workout] });
    const shown = { name: "Peito", exerciseIds: ["a"] };
    act(() => store.current.updateWorkout("w", { name: "Push", exerciseIds: ["a"] }, shown));
    await flush();
    expect(persist.saveWorkout).toHaveBeenCalledWith({ ...workout, name: "Push", exerciseIds: ["a"] }, { ...workout, ...shown });
  });

  it("remover o treino tira ele da agenda sem mandar a agenda da tela por cima da salva", async () => {
    const { store, persist } = setup();
    act(() => {
      store.current.addWorkout("Peito", []);
    });
    const id = store.current.workouts[0].id;
    act(() => store.current.planDay("2026-03-02", { type: "workout", workoutId: id }, false));
    expect(store.current.schedule.days).toHaveLength(1);
    act(() => store.current.removeWorkout(id));
    expect(store.current.workouts.find((w) => w.id === id)).toBeUndefined();
    expect(store.current.schedule.days).toHaveLength(0);
    await flush();
    expect(persist.deleteWorkout).toHaveBeenCalledWith(id);
    // só o salvamento de planejar o dia: quem limpa a agenda salva é o servidor
    await flush();
    expect(persist.saveSchedule).toHaveBeenCalledOnce();
  });
});

describe("useWorkoutStore: agenda", () => {
  it("repetir toda semana cria uma regra; parar de repetir salva de novo", async () => {
    const { store, persist } = setup();
    act(() => store.current.planDay("2026-03-02", { type: "rest" }, true));
    expect(store.current.schedule.rules).toHaveLength(1);
    const planned = store.current.schedule;
    await flush();
    expect(persist.saveSchedule).toHaveBeenCalledWith(planned, { days: [], rules: [] });
    act(() => store.current.planDay("2026-03-09", { type: "none" }, false, true));
    await flush();
    expect(persist.saveSchedule).toHaveBeenLastCalledWith(store.current.schedule, planned);
  });
});

describe("useWorkoutStore: sessões", () => {
  it("só uma sessão por vez: começar de novo retoma a ativa", async () => {
    const { store, persist } = setup();
    let first = "";
    act(() => {
      first = store.current.startSession(null).id;
    });
    expect(store.current.activeSession?.name).toBe("Treino livre");
    let second = "";
    act(() => {
      second = store.current.startSession(null).id;
    });
    expect(second).toBe(first);
    expect(store.current.sessions).toHaveLength(1);
    await flush();
    expect(persist.saveSession).toHaveBeenCalledTimes(1);
  });

  it("finalizar tira a sessão de ativa, entra no histórico e salva", async () => {
    const { store, persist } = setup();
    let id = "";
    act(() => {
      id = store.current.startSession(null).id;
    });
    act(() => store.current.finishSession(id));
    expect(store.current.activeSession).toBeNull();
    expect(store.current.finishedSessions.map((s) => s.id)).toEqual([id]);
    await flush();
    expect(persist.saveSession).toHaveBeenLastCalledWith(
      expect.objectContaining({ id, finishedAt: expect.any(Number) }),
      expect.objectContaining({ id, finishedAt: null }),
      [],
    );
  });

  it("com o relógio atrasado, finalizar ainda funciona, e o término é o início", async () => {
    const startedAt = Date.now() + 3_600_000;
    const { store, persist } = setup({
      sessions: [{ id: "x", workoutId: null, name: "Treino livre", startedAt, finishedAt: null }],
    });
    act(() => store.current.finishSession("x"));
    expect(store.current.activeSession).toBeNull();
    await flush();
    expect(persist.saveSession).toHaveBeenLastCalledWith(
      expect.objectContaining({ finishedAt: startedAt }),
      expect.objectContaining({ finishedAt: null }),
      [],
    );
  });

  it("reabrir devolve a sessão ao andamento com as mesmas séries, e salva", async () => {
    const { store, persist } = setup();
    let id = "";
    act(() => {
      id = store.current.startSession(null).id;
    });
    act(() => {
      store.current.addSet("supino-reto", "barbell", "weight", 40, 10, id);
    });
    act(() => store.current.finishSession(id));
    act(() => store.current.reopenSession(id));
    expect(store.current.activeSession?.id).toBe(id);
    expect(store.current.setsBySession.get(id)).toHaveLength(1);
    await flush();
    expect(persist.saveSession).toHaveBeenLastCalledWith(
      expect.objectContaining({ id, finishedAt: null, reopenedAt: expect.any(Number) }),
      expect.objectContaining({ id, finishedAt: expect.any(Number) }),
    );
  });

  it("não reabre com outra sessão em andamento", async () => {
    const { store, persist } = setup({
      sessions: [
        { id: "aberta", workoutId: null, name: "Outra", startedAt: 5, finishedAt: null },
        { id: "x", workoutId: null, name: "Treino livre", startedAt: 1, finishedAt: 2 },
      ],
    });
    act(() => store.current.reopenSession("x"));
    expect(store.current.activeSession?.id).toBe("aberta");
    await flush();
    expect(persist.saveSession).not.toHaveBeenCalled();
  });

  it("corrigir o término salva o novo horário, nunca antes do início", async () => {
    const { store } = setup({
      sessions: [{ id: "x", workoutId: null, name: "Treino livre", startedAt: 100, finishedAt: 900 }],
    });
    act(() => store.current.finishSession("x", 300));
    expect(store.current.finishedSessions[0].finishedAt).toBe(300);
    act(() => store.current.finishSession("x", 50));
    expect(store.current.finishedSessions[0].finishedAt).toBe(100);
  });

  it("anotar a sessão salva a nota", async () => {
    const { store, persist } = setup();
    let id = "";
    act(() => {
      id = store.current.startSession(null).id;
    });
    act(() => store.current.updateSession(id, { note: "pesado hoje" }));
    expect(store.current.sessions[0].note).toBe("pesado hoje");
    act(() => void window.dispatchEvent(new Event("pagehide")));
    await flush();
    expect(persist.saveSession).toHaveBeenLastCalledWith(
      expect.objectContaining({ id, note: "pesado hoje" }),
      expect.objectContaining({ id }),
    );
  });

  it("remover a sessão apaga as séries dela, e só as dela", async () => {
    const { store, persist } = setup();
    let id = "";
    act(() => {
      id = store.current.startSession(null).id;
    });
    act(() => {
      store.current.addSet("supino-reto", "barbell", "weight", 40, 10, id);
      store.current.addSet("supino-reto", "barbell", "weight", 40, 10);
    });
    expect(store.current.setsBySession.get(id)).toHaveLength(1);
    act(() => store.current.removeSession(id));
    expect(store.current.sessions).toEqual([]);
    expect(store.current.sets).toHaveLength(1);
    await flush();
    expect(persist.deleteSession).toHaveBeenCalledWith(id, { finished: false, setIds: [expect.any(String)] });
  });
});

describe("useWorkoutStore: treino inteiro sem sinal, com outro em andamento em outro aparelho", () => {
  /** Começa, registra uma série e termina antes de o servidor recusar o começo. */
  const wholeWorkout = async (answers: SaveResult[]) => {
    const { store, persist } = setup();
    let arrive = () => {};
    vi.mocked(persist.saveSession).mockImplementation(async () => answers.shift());
    vi.mocked(persist.saveSession).mockImplementationOnce(
      () => new Promise((resolve) => (arrive = () => resolve(answers.shift()))),
    );
    let id = "";
    act(() => void (id = store.current.startSession(null).id));
    act(() => void store.current.addSet("supino-reto", "barbell", "weight", 40, 10, id));
    act(() => store.current.updateSession(id, { note: "oi" }));
    act(() => store.current.finishSession(id));
    arrive();
    await flush();
    return { store, persist, id };
  };

  it("a recusa do começo espera o término, que leva as séries e cria o treino terminado", async () => {
    const { store, persist, id } = await wholeWorkout(["conflict", "conflict", "saved"]);
    const [set] = store.current.sets;
    expect(vi.mocked(persist.saveSession).mock.calls.at(-1)).toEqual([
      expect.objectContaining({ id, note: "oi", finishedAt: expect.any(Number) }),
      expect.objectContaining({ id, finishedAt: null }),
      [set.id],
    ]);
    expect(store.current.finishedSessions.map((s) => s.id)).toEqual([id]);
    expect(set.sessionId).toBe(id);
    expect(store.current).toMatchObject({ sessionRefused: false, syncConflict: false, saving: false });
  });

  it("se o término também é recusado, o treino sai da tela, as séries ficam e o aviso aparece", async () => {
    const { store } = await wholeWorkout(["conflict", "conflict", "conflict"]);
    expect(store.current.sessions).toEqual([]);
    expect(store.current.sets).toEqual([expect.objectContaining({ sessionId: undefined })]);
    expect(store.current.sessionRefused).toBe(true);
  });
});

describe("useWorkoutStore: apagar uma sessão que mudou em outro aparelho", () => {
  const set = { id: "a", exerciseId: "supino-reto", sessionId: "x", loadType: "weight" as const, load: 40, reps: 10, createdAt: 1 };
  const session = { id: "x", workoutId: null, name: "Treino livre", startedAt: 1, finishedAt: 2 };

  it("manda a sessão como a tela a via, também pelo histórico", async () => {
    const { store, persist } = setup({ sessions: [session], sets: [set, { ...set, id: "avulsa", sessionId: undefined }] });
    act(() => store.current.removeSession("x"));
    await flush();
    expect(persist.deleteSession).toHaveBeenCalledExactlyOnceWith("x", { finished: true, setIds: ["a"] });
    expect(store.current.sessionKept).toBe(false);
  });

  it("recusado, avisa que o treino continua salvo", async () => {
    const { store, persist } = setup({ sessions: [{ ...session, finishedAt: null }] });
    vi.mocked(persist.deleteSession).mockResolvedValueOnce("conflict");
    act(() => store.current.removeSession("x"));
    await flush();
    expect(store.current.sessionKept).toBe(true);
    expect(store.current.sessionRefused).toBe(false);
  });
});

describe("useWorkoutStore: apagar tudo", () => {
  it("só está apagado quando o servidor responde", async () => {
    const { store, persist } = setup();
    vi.mocked(persist.clearAllData).mockResolvedValueOnce("signed-out");
    act(() => store.current.clearAll());
    await flush();
    expect(store.current.clearStatus).toBe("waiting");
    act(() => store.current.retrySync());
    await flush();
    expect(store.current.clearStatus).toBe("done");
    // o que vem depois não muda o que já foi apagado
    act(() => store.current.setRestSeconds(120));
    await flush();
    expect(store.current.clearStatus).toBe("done");
  });

  it("recusado, não diz que apagou", async () => {
    const { store, persist } = setup();
    vi.mocked(persist.clearAllData).mockResolvedValueOnce("invalid");
    act(() => store.current.clearAll());
    await flush();
    expect(store.current.clearStatus).toBeNull();
  });
});

describe("useWorkoutStore: antes de sair da conta", () => {
  it("savePending envia o que falta e diz quantas mudanças sobraram", async () => {
    const { store, persist } = setup();
    vi.mocked(persist.saveRestSeconds).mockResolvedValue("signed-out");
    act(() => store.current.setRestSeconds(120));
    act(() => store.current.setRestSeconds(150));
    let left = -1;
    await act(async () => void (left = await store.current.savePending()));
    expect(left).toBe(2);
    vi.mocked(persist.saveRestSeconds).mockResolvedValue("saved");
    await act(async () => void (left = await store.current.savePending()));
    expect(left).toBe(0);
    expect(store.current.saving).toBe(false);
  });

  it("uma chamada que não responde não prende a saída", async () => {
    vi.useFakeTimers();
    try {
      const { store, persist } = setup();
      vi.mocked(persist.saveRestSeconds).mockReturnValue(new Promise(() => {}));
      act(() => store.current.setRestSeconds(120));
      const left = store.current.savePending();
      await act(() => vi.advanceTimersByTimeAsync(SAVE_PENDING_MS));
      expect(await left).toBe(1);
      act(() => store.current.dropPending());
      expect(store.current.saving).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("useWorkoutStore: observação da sessão", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const session = { id: "s", workoutId: null, name: "Treino livre", startedAt: 1, finishedAt: null };

  /** Uma sessão aberta em que se digita, letra por letra, uma observação. */
  const typing = async (text: string) => {
    const persist = mockPersistence();
    const { result: store, unmount } = renderHook(() => useWorkoutStore({ ...EMPTY, sessions: [session] }, persist));
    for (let end = 1; end <= text.length; end += 1) {
      act(() => store.current.updateSession("s", { note: text.slice(0, end) }));
    }
    await flush();
    return { store, persist, unmount };
  };

  it("junta as teclas num salvamento só, depois da pausa", async () => {
    const { store, persist } = await typing("pesado");
    expect(store.current.sessions[0].note).toBe("pesado");
    expect(store.current.saving).toBe(true);
    expect(persist.saveSession).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(NOTE_DELAY_MS));
    await flush();
    expect(persist.saveSession).toHaveBeenCalledExactlyOnceWith({ ...session, note: "pesado" }, session);
    expect(store.current.saving).toBe(false);
  });

  it.each([
    ["fechar a aba", () => window.dispatchEvent(new Event("pagehide"))],
    [
      "trocar de app no celular",
      () => {
        vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
        document.dispatchEvent(new Event("visibilitychange"));
      },
    ],
  ])("%s salva o texto sem esperar a pausa", async (_, leave) => {
    const { persist } = await typing("oi");
    act(() => void leave());
    await flush();
    expect(persist.saveSession).toHaveBeenCalledExactlyOnceWith({ ...session, note: "oi" }, session);
  });

  it("desmontar o app também salva", async () => {
    const { persist, unmount } = await typing("oi");
    unmount();
    await flush();
    expect(persist.saveSession).toHaveBeenCalledExactlyOnceWith({ ...session, note: "oi" }, session);
  });

  it("finalizar logo depois de digitar leva a observação antes", async () => {
    const { store, persist } = await typing("oi");
    act(() => store.current.finishSession("s"));
    act(() => void vi.advanceTimersByTime(NOTE_DELAY_MS));
    await flush();
    const noted = { ...session, note: "oi" };
    expect(vi.mocked(persist.saveSession).mock.calls).toEqual([
      [noted, session],
      [{ ...noted, finishedAt: expect.any(Number) }, noted, []],
    ]);
  });

  it("descartar a sessão ou apagar tudo descarta a observação que esperava", async () => {
    for (const erase of ["removeSession", "clearAll"] as const) {
      const { store, persist } = await typing("oi");
      act(() => store.current[erase]("s"));
      act(() => void vi.advanceTimersByTime(NOTE_DELAY_MS));
      await flush();
      expect(persist.saveSession).not.toHaveBeenCalled();
      expect(store.current.saving).toBe(false);
    }
  });
});

describe("useWorkoutStore: sessão recusada", () => {
  it("outro aparelho já tinha uma sessão aberta: a daqui sai da tela e as séries ficam sem sessão", async () => {
    const { store, persist } = setup();
    let finish: (result: "conflict") => void = () => {};
    vi.mocked(persist.saveSession).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    let id = "";
    act(() => {
      id = store.current.startSession(null).id;
    });
    act(() => {
      store.current.addSet("supino-reto", "barbell", "weight", 40, 10, id);
    });
    expect(store.current.activeSession?.id).toBe(id);

    await act(async () => finish("conflict"));
    await flush();
    expect(store.current.sessionRefused).toBe(true);
    expect(store.current.sessions).toEqual([]);
    expect(store.current.activeSession).toBeNull();
    expect(store.current.sets).toHaveLength(1);
    expect(store.current.sets[0].sessionId).toBeUndefined();
    expect(store.current.setsByExercise.get("supino-reto")).toHaveLength(1);
  });

  it("a reabertura recusada volta a mostrar a sessão terminada, com as séries", async () => {
    const { store, persist } = setup({
      sessions: [{ id: "x", workoutId: null, name: "Treino livre", startedAt: 1, finishedAt: 2 }],
      sets: [{ id: "a", exerciseId: "supino-reto", sessionId: "x", loadType: "weight", load: 40, reps: 10, createdAt: 1 }],
    });
    vi.mocked(persist.saveSession).mockResolvedValueOnce("conflict");
    act(() => store.current.reopenSession("x"));
    await flush();
    expect(store.current.activeSession).toBeNull();
    expect(store.current.finishedSessions[0]).toMatchObject({ id: "x", finishedAt: 2 });
    expect(store.current.setsBySession.get("x")).toHaveLength(1);
    expect(store.current.syncConflict).toBe(true);
    expect(store.current.sessionRefused).toBe(false);
  });

  it("o conflito de uma edição da sessão não a tira da tela", async () => {
    const { store, persist } = setup();
    let id = "";
    act(() => {
      id = store.current.startSession(null).id;
    });
    await flush();
    vi.mocked(persist.saveSession).mockResolvedValueOnce("conflict");
    act(() => store.current.updateSession(id, { note: "nota" }));
    act(() => void window.dispatchEvent(new Event("pagehide")));
    await waitFor(() => expect(store.current.syncConflict).toBe(true));
    expect(store.current.sessionRefused).toBe(false);
    expect(store.current.sessions.map((s) => s.id)).toEqual([id]);
  });
});

describe("useWorkoutStore: cardio", () => {
  it("salva sessões e o perfil, e remove sessões", async () => {
    const { store, persist } = setup({ healthConsentAt: 1 });
    let id = "";
    act(() => {
      id = store.current.addCardioSession({
        speedKmh: 6,
        inclinePct: 2,
        minutes: 30,
        weightKg: 70,
        kcal: 200,
        avgHr: 130,
      }).id;
    });
    expect(store.current.cardioSessions).toHaveLength(1);
    await flush();
    expect(persist.saveCardioSession).toHaveBeenCalledWith(store.current.cardioSessions[0]);
    act(() => store.current.saveCardioProfile({ weightKg: 70, age: 30, sex: "male" }));
    expect(store.current.cardioProfile).toEqual({ weightKg: 70, age: 30, sex: "male" });
    await flush();
    expect(persist.saveCardioProfile).toHaveBeenCalled();
    act(() => store.current.removeCardioSession(id));
    expect(store.current.cardioSessions).toEqual([]);
    await flush();
    expect(persist.deleteCardioSession).toHaveBeenCalledWith(id);
  });
});

describe("useWorkoutStore: consentimento dos dados de saúde", () => {
  const profile = { weightKg: 70, age: 30, sex: "male" as const };

  it("sem a autorização, o perfil não é guardado nem enviado", async () => {
    const { store, persist } = setup();
    act(() => store.current.saveCardioProfile(profile));
    expect(store.current.cardioProfile).toBeNull();
    await flush();
    expect(persist.saveCardioProfile).not.toHaveBeenCalled();
  });

  it("autorizar guarda a data, e só depois o perfil é enviado, nessa ordem", async () => {
    const { store, persist } = setup();
    vi.spyOn(Date, "now").mockReturnValue(5000);
    act(() => store.current.giveHealthConsent());
    expect(store.current.healthConsentAt).toBe(5000);
    act(() => store.current.saveCardioProfile(profile));
    expect(store.current.cardioProfile).toEqual(profile);
    await flush();
    expect(persist.giveHealthConsent).toHaveBeenCalledWith(5000);
    const order = (fn: unknown) => (fn as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0];
    expect(order(persist.giveHealthConsent)).toBeLessThan(order(persist.saveCardioProfile));
  });

  it("autorizar de novo mantém a primeira data e não envia nada", async () => {
    const { store, persist } = setup({ healthConsentAt: 1 });
    act(() => store.current.giveHealthConsent());
    expect(store.current.healthConsentAt).toBe(1);
    await flush();
    expect(persist.giveHealthConsent).not.toHaveBeenCalled();
  });

  it("retirar apaga o perfil e o cardio salvo, e mantém os treinos", async () => {
    const workout = { id: "w", name: "Push", exerciseIds: [], createdAt: 1 };
    const cardio = { id: "c", createdAt: 1, speedKmh: 6, inclinePct: 2, minutes: 30, weightKg: 70, kcal: 200, avgHr: 130 };
    const { store, persist } = setup({
      healthConsentAt: 1,
      cardioProfile: profile,
      cardioSessions: [cardio],
      workouts: [workout],
    });
    const askedAt = Date.now();
    act(() => store.current.revokeHealthConsent());
    expect(store.current.healthConsentAt).toBeNull();
    expect(store.current.cardioProfile).toBeNull();
    expect(store.current.cardioSessions).toEqual([]);
    expect(store.current.workouts).toEqual([workout]);
    await flush();
    // a hora do pedido vai junto: se ele esperar o sinal, o cardio registrado depois fica
    expect(persist.revokeHealthConsent).toHaveBeenCalledExactlyOnceWith(expect.any(Number));
    expect(vi.mocked(persist.revokeHealthConsent).mock.calls[0][0]).toBeGreaterThanOrEqual(askedAt);
  });
});

describe("useWorkoutStore: as telas guardadas no navegador ao apagar dados", () => {
  const erase = vi.fn<(name: string) => Promise<boolean>>();
  beforeEach(() => {
    erase.mockReset().mockResolvedValue(true);
    vi.stubGlobal("caches", { delete: erase });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.unstubAllGlobals());

  const CASES = [
    { name: "apagar todos os dados", method: "clearAllData", ask: "clearAll" },
    { name: "retirar o consentimento", method: "revokeHealthConsent", ask: "revokeHealthConsent" },
  ] as const;

  describe.each(CASES)("$name", ({ method, ask }) => {
    it("com sinal, saem só depois de o servidor confirmar", async () => {
      const { store, persist } = setup({ healthConsentAt: 1 });
      let confirm = () => {};
      vi.mocked(persist[method]).mockReturnValueOnce(new Promise((resolve) => (confirm = () => resolve("saved"))));
      act(() => store.current[ask]());
      await flush();
      expect(erase).not.toHaveBeenCalled();
      confirm();
      await flush();
      expect(erase).toHaveBeenCalledExactlyOnceWith(APP_CACHE_NAME);
    });

    it("sem sinal, saem no pedido e de novo quando o servidor confirma", async () => {
      const { store, persist } = setup({ healthConsentAt: 1 });
      vi.mocked(persist[method]).mockRejectedValueOnce(new Error("offline"));
      act(() => store.current[ask]());
      await flush();
      expect(erase).toHaveBeenCalledTimes(1);
      act(() => store.current.retrySync());
      await flush();
      expect(erase).toHaveBeenCalledTimes(2);
      expect(store.current.saving).toBe(false);
    });

    it("atrás de outra mudança que espera o sinal, saem no pedido", async () => {
      const { store, persist } = setup({ healthConsentAt: 1 });
      vi.mocked(persist.saveRestSeconds).mockRejectedValueOnce(new Error("offline"));
      act(() => store.current.setRestSeconds(60));
      await flush();
      expect(erase).not.toHaveBeenCalled();
      act(() => store.current[ask]());
      await flush();
      expect(persist[method]).not.toHaveBeenCalled();
      expect(erase).toHaveBeenCalledTimes(1);
    });

    it("se o servidor recusar, ficam", async () => {
      const { store, persist } = setup({ healthConsentAt: 1 });
      vi.mocked(persist[method]).mockResolvedValueOnce("invalid");
      act(() => store.current[ask]());
      await flush();
      expect(store.current.syncInvalid).toBe(true);
      expect(erase).not.toHaveBeenCalled();
    });

    it("falha ao limpar não impede a exclusão nem as mudanças seguintes", async () => {
      erase.mockRejectedValue(new Error("sem acesso ao cache"));
      const { store, persist } = setup({ healthConsentAt: 1 });
      act(() => store.current[ask]());
      act(() => store.current.setRestSeconds(60));
      await flush();
      expect(erase).toHaveBeenCalled();
      expect(persist[method]).toHaveBeenCalledOnce();
      expect(persist.saveRestSeconds).toHaveBeenCalledWith(60);
      expect(store.current.saving).toBe(false);
    });
  });

  it("apagar só um registro não mexe nas telas guardadas", async () => {
    const { store } = setup();
    act(() => store.current.removeWorkout("w"));
    await flush();
    expect(erase).not.toHaveBeenCalled();
  });
});

describe("useWorkoutStore: geral", () => {
  it("o descanso fica dentro dos limites, e é o valor limitado que vai para o servidor", async () => {
    const { store, persist } = setup();
    act(() => store.current.setRestSeconds(-10));
    expect(store.current.restSeconds).toBeGreaterThan(0);
    await flush();
    expect(persist.saveRestSeconds).toHaveBeenCalledWith(store.current.restSeconds);
  });

  it("apagar tudo zera os dados de uma vez e mantém o descanso", async () => {
    const { store, persist } = setup({
      restSeconds: 120,
      cardioProfile: { weightKg: 70, age: 30, sex: "male" },
      healthConsentAt: 1,
    });
    act(() => {
      store.current.addWorkout("Peito", []);
      store.current.addSet("supino-reto", "barbell", "weight", 40, 10);
    });
    act(() => store.current.clearAll());
    expect(store.current.workouts).toEqual([]);
    expect(store.current.sets).toEqual([]);
    expect(store.current.cardioProfile).toBeNull();
    expect(store.current.healthConsentAt).toBeNull();
    expect(store.current.schedule).toEqual({ days: [], rules: [] });
    expect(store.current.restSeconds).toBe(120);
    await flush();
    expect(persist.clearAllData).toHaveBeenCalledOnce();
  });

  it("apagar tudo diz quando foi pedido e como estava a agenda, para não apagar o que vier depois", async () => {
    const schedule: AppData["schedule"] = { days: [{ date: "2026-03-02", plan: { type: "rest" } }], rules: [] };
    const { store, persist } = setup({ schedule });
    const before = Date.now();
    act(() => store.current.clearAll());
    await flush();
    expect(persist.clearAllData).toHaveBeenCalledWith(expect.any(Number), schedule);
    const [requestedAt] = vi.mocked(persist.clearAllData).mock.calls[0];
    expect(requestedAt).toBeGreaterThanOrEqual(before);
    expect(requestedAt).toBeLessThanOrEqual(Date.now());
  });

  it("saving fica ligado até o servidor responder", async () => {
    const { store, persist } = setup();
    let finish = () => {};
    vi.mocked(persist.saveWorkout).mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    expect(store.current.saving).toBe(false);
    act(() => {
      store.current.addWorkout("Peito", []);
    });
    expect(store.current.saving).toBe(true);
    await act(async () => finish());
    expect(store.current.saving).toBe(false);
  });

  it("se outro aparelho mudou a mesma coisa, avisa com syncConflict", async () => {
    const { store, persist } = setup();
    vi.mocked(persist.saveWorkout).mockResolvedValueOnce("conflict");
    act(() => {
      store.current.addWorkout("Peito", []);
    });
    await waitFor(() => expect(store.current.syncConflict).toBe(true));
    expect(store.current.syncError).toBe(false);
  });

  it("com a conta no limite de registros, avisa com syncFull e não tenta de novo", async () => {
    const { store, persist } = setup();
    vi.mocked(persist.saveCardioSession).mockResolvedValueOnce("full");
    act(() => {
      store.current.addCardioSession({ speedKmh: 6, inclinePct: 2, minutes: 30, weightKg: 80, kcal: 200, avgHr: 120 });
    });
    await waitFor(() => expect(store.current.syncFull).toBe(true));
    expect(store.current.syncError).toBe(false);
    expect(store.current.saving).toBe(false);
    expect(persist.saveCardioSession).toHaveBeenCalledTimes(1);
  });

  it("sem rede, guarda a mudança (a tela segura o fechamento) e salva ao tentar de novo", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { store, persist } = setup();
    vi.mocked(persist.saveWorkout).mockRejectedValueOnce(new Error("offline"));
    act(() => {
      store.current.addWorkout("Peito", []);
    });
    await waitFor(() => expect(store.current.syncError).toBe(true));
    // continua pendente: nada foi descartado e o aviso de fechar a aba segue ligado
    expect(store.current.saving).toBe(true);
    act(() => store.current.retrySync());
    await flush();
    expect(persist.saveWorkout).toHaveBeenCalledTimes(2);
    expect(store.current.syncError).toBe(false);
    expect(store.current.saving).toBe(false);
  });

  it("dado recusado pelo servidor avisa com syncInvalid e não tenta de novo", async () => {
    const { store, persist } = setup();
    vi.mocked(persist.saveWorkout).mockResolvedValueOnce("invalid");
    act(() => {
      store.current.addWorkout("Peito", []);
    });
    await waitFor(() => expect(store.current.syncInvalid).toBe(true));
    expect(store.current.syncError).toBe(false);
    expect(store.current.saving).toBe(false);
    expect(persist.saveWorkout).toHaveBeenCalledTimes(1);
  });

  it("fora da conta, a mudança espera (syncFailure) e é salva ao tentar de novo", async () => {
    const { store, persist } = setup();
    vi.mocked(persist.saveWorkout).mockResolvedValueOnce("signed-out");
    act(() => {
      store.current.addWorkout("Peito", []);
    });
    await waitFor(() => expect(store.current.syncFailure).toBe("signed-out"));
    expect(store.current.saving).toBe(true);
    act(() => store.current.retrySync());
    await flush();
    expect(persist.saveWorkout).toHaveBeenCalledTimes(2);
    expect(store.current.syncFailure).toBeNull();
    expect(store.current.saving).toBe(false);
  });

  it("se salvar falhar, avisa com syncError", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { store, persist } = setup();
    vi.mocked(persist.saveWorkout).mockRejectedValueOnce(new Error("offline"));
    act(() => {
      store.current.addWorkout("Peito", []);
    });
    // a tela já mostra o treino; o erro chega depois
    expect(store.current.workouts).toHaveLength(1);
    await waitFor(() => expect(store.current.syncError).toBe(true));
    expect(console.error).toHaveBeenCalled();
  });
});

describe("useWorkoutStore: fila guardada entre visitas", () => {
  it("guarda no armazenamento o que ainda não foi salvo e apaga quando chega", async () => {
    const persist = mockPersistence();
    let finish: () => void = () => {};
    vi.mocked(persist.saveWorkout).mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)));
    const storage = { start: vi.fn(() => () => {}), save: vi.fn() };
    const { result } = renderHook(() => useWorkoutStore(EMPTY, persist, storage));
    act(() => {
      result.current.addWorkout("Peito", []);
    });
    expect(storage.save).toHaveBeenLastCalledWith([
      { method: "saveWorkout", args: [expect.objectContaining({ name: "Peito" })] },
    ]);
    await act(async () => finish());
    await flush();
    expect(storage.save).toHaveBeenLastCalledWith([]);
  });

  it("mostra e reenvia o que ficou da última visita", async () => {
    const persist = mockPersistence();
    const set = {
      id: "s-offline",
      exerciseId: "supino-reto",
      loadType: "weight" as const,
      load: 42,
      reps: 9,
      createdAt: 1,
    };
    const storage: PendingStorage = {
      start: (restore) => {
        restore([{ method: "saveSet", args: [set] }]);
        return () => {};
      },
      save: vi.fn(),
    };
    const { result } = renderHook(() => useWorkoutStore(EMPTY, persist, storage));
    expect(result.current.sets).toEqual([set]);
    await flush();
    expect(persist.saveSet).toHaveBeenCalledTimes(1);
    expect(persist.saveSet).toHaveBeenCalledWith(set);
    expect(storage.save).toHaveBeenLastCalledWith([]);
  });

  it("adota depois a fila de uma aba que fechou, por cima do que já está na tela", async () => {
    const persist = mockPersistence();
    let restore: (ops: PendingOp[]) => void = () => {};
    const stop = vi.fn();
    const storage: PendingStorage = {
      start: (callback) => {
        restore = callback;
        return stop;
      },
      save: vi.fn(),
    };
    const { result, unmount } = renderHook(() => useWorkoutStore(EMPTY, persist, storage));
    act(() => {
      result.current.addWorkout("Peito", []);
    });
    const set = { id: "s-outra-aba", exerciseId: "supino-reto", loadType: "weight" as const, load: 30, reps: 8, createdAt: 2 };
    act(() => restore([{ method: "saveSet", args: [set] }, { method: "saveRestSeconds", args: [120] }]));
    expect(result.current.workouts.map((w) => w.name)).toEqual(["Peito"]);
    expect(result.current.sets).toEqual([set]);
    expect(result.current.restSeconds).toBe(120);
    await flush();
    expect(persist.saveSet).toHaveBeenCalledWith(set);
    expect(persist.saveRestSeconds).toHaveBeenCalledWith(120);
    unmount();
    expect(stop).toHaveBeenCalled();
  });
});

describe("useWorkoutStore: o que o servidor aceitou", () => {
  const setupSaved = (persist: Persistence) => {
    const onSaved = vi.fn<(op: PendingOp) => Promise<void>>(async () => {});
    const { result } = renderHook(() => useWorkoutStore(EMPTY, persist, undefined, onSaved));
    return { store: result, onSaved };
  };

  it("cada mudança salva é avisada antes de sair da fila", async () => {
    const { store, onSaved } = setupSaved(mockPersistence());
    let finish: () => void = () => {};
    onSaved.mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)));
    act(() => {
      store.current.startSession(null);
    });
    await flush();
    expect(onSaved).toHaveBeenCalledWith({ method: "saveSession", args: [store.current.activeSession] });
    expect(store.current.saving).toBe(true);
    await act(async () => finish());
    await flush();
    expect(store.current.saving).toBe(false);
  });

  it("o que foi recusado, ou apaga os dados, não é avisado", async () => {
    const persist = mockPersistence();
    vi.mocked(persist.saveSet).mockResolvedValue("conflict");
    const { store, onSaved } = setupSaved(persist);
    act(() => {
      store.current.addSet("supino-reto", "barbell", "weight", 40, 10);
    });
    act(() => store.current.revokeHealthConsent());
    act(() => store.current.clearAll());
    await flush();
    expect(persist.clearAllData).toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("só fica pronto depois de o armazenamento devolver a fila de antes", () => {
    let ready: () => void = () => {};
    const storage: PendingStorage = {
      start: (_, onReady) => {
        ready = onReady;
        return () => {};
      },
      save: vi.fn(),
    };
    const { result } = renderHook(() => useWorkoutStore(EMPTY, mockPersistence(), storage));
    expect(result.current.restored).toBe(false);
    act(() => ready());
    expect(result.current.restored).toBe(true);
  });
});
