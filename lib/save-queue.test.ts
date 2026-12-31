import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RETRY_DELAYS_MS, STUCK_AFTER, createSaveQueue, type SaveQueueState } from "@/lib/save-queue";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const IDLE: SaveQueueState = {
  pending: 0,
  failure: null,
  stuck: false,
  conflict: false,
  full: false,
  invalid: false,
  expired: false,
};

const setup = () => {
  const states: SaveQueueState[] = [];
  const queue = createSaveQueue((state) => states.push(state), { onError: () => {} });
  const last = () => states.at(-1);
  return { queue, last };
};

describe("createSaveQueue: sair da conta", () => {
  it("flush envia já o que esperava uma nova tentativa, e avisa quando a fila esvazia", async () => {
    const { queue, last } = setup();
    const save = vi.fn(async () => {}).mockRejectedValueOnce(new Error("offline"));
    queue.enqueue(save);
    await vi.advanceTimersByTimeAsync(0);
    expect(last()?.failure).toBe("network");
    expect(await queue.flush()).toBe(true);
    expect(save).toHaveBeenCalledTimes(2);
    expect(queue.items()).toEqual([]);
    expect(await queue.flush()).toBe(true);
  });

  it("flush responde na primeira falha, também a de uma mudança que já estava indo", async () => {
    const { queue } = setup();
    queue.enqueue(async () => "signed-out");
    expect(await queue.flush()).toBe(false);
    expect(queue.items()).toHaveLength(1);
  });

  it("clear esvazia a fila, e nada mais é enviado", async () => {
    const { queue, last } = setup();
    const save = vi.fn().mockRejectedValue(new Error("offline"));
    queue.enqueue(save);
    queue.enqueue(save);
    await vi.advanceTimersByTimeAsync(0);
    queue.clear();
    expect(last()).toEqual(IDLE);
    await vi.runAllTimersAsync();
    expect(save).toHaveBeenCalledOnce();
  });
});

describe("createSaveQueue", () => {
  it("salva em ordem, uma de cada vez", async () => {
    const { queue, last } = setup();
    const order: string[] = [];
    queue.enqueue(async () => order.push("salvar série"));
    queue.enqueue(async () => order.push("apagar série"));
    await vi.runAllTimersAsync();
    expect(order).toEqual(["salvar série", "apagar série"]);
    expect(last()).toEqual({ ...IDLE });
  });

  it("sem rede, guarda a mudança e tenta de novo sozinha, sem passar as seguintes na frente", async () => {
    const { queue, last } = setup();
    const order: string[] = [];
    let online = false;
    queue.enqueue(async () => {
      if (!online) throw new Error("offline");
      order.push("série 1");
    });
    queue.enqueue(async () => order.push("série 2"));
    await vi.advanceTimersByTimeAsync(0);
    expect(last()).toEqual({ ...IDLE, pending: 2, failure: "network" });
    expect(order).toEqual([]);

    // segunda falha: a espera cresce
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]);
    expect(last()?.failure).toBe("network");

    online = true;
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[1]);
    expect(order).toEqual(["série 1", "série 2"]);
    expect(last()).toEqual({ ...IDLE });
  });

  it("\"Tentar de novo\" não espera a próxima tentativa", async () => {
    const { queue, last } = setup();
    const save = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    queue.enqueue(save);
    await vi.advanceTimersByTimeAsync(0);
    expect(last()?.failure).toBe("network");
    queue.retryNow();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(2);
    expect(last()).toEqual({ ...IDLE });
  });

  it("diz o que está esperando ao falhar e quando outra mudança entra na espera", async () => {
    const onWaiting = vi.fn();
    const queue = createSaveQueue<string>(() => {}, { onError: () => {}, onWaiting });
    queue.enqueue(vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined), "série");
    expect(onWaiting).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(0);
    expect(onWaiting).toHaveBeenLastCalledWith(["série"]);
    queue.enqueue(async () => {}, "apagar tudo");
    expect(onWaiting).toHaveBeenLastCalledWith(["série", "apagar tudo"]);
    await vi.runAllTimersAsync();
    expect(onWaiting).toHaveBeenCalledTimes(2);
  });

  it("conflito avisa e segue com a fila", async () => {
    const { queue, last } = setup();
    const next = vi.fn(async () => {});
    queue.enqueue(async () => "conflict");
    queue.enqueue(next);
    await vi.runAllTimersAsync();
    expect(next).toHaveBeenCalled();
    expect(last()).toEqual({ ...IDLE, conflict: true });
  });

  it("conta cheia avisa, não tenta de novo e tira a mudança da fila guardada", async () => {
    const stored: string[][] = [];
    const states: SaveQueueState[] = [];
    const queue = createSaveQueue<string>((state) => states.push(state), {
      onError: () => {},
      onQueueChange: (items) => stored.push(items),
    });
    const save = vi.fn(async () => "full");
    queue.enqueue(save, "nova série");
    await vi.runAllTimersAsync();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(stored.at(-1)).toEqual([]);
    expect(states.at(-1)).toEqual({ ...IDLE, full: true });
  });
  it("dado recusado (\"invalid\") avisa, sai da fila e não trava as seguintes", async () => {
    const { queue, last } = setup();
    const refused = vi.fn(async () => "invalid");
    const next = vi.fn(async () => "saved");
    queue.enqueue(refused);
    queue.enqueue(next);
    await vi.runAllTimersAsync();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(refused).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledTimes(1);
    expect(last()).toEqual({ ...IDLE, invalid: true });
  });

  it("registro que chegou tarde demais (\"expired\") avisa, sai da fila e não trava as seguintes", async () => {
    const { queue, last } = setup();
    const refused = vi.fn(async () => "expired");
    const next = vi.fn(async () => "saved");
    queue.enqueue(refused);
    queue.enqueue(next);
    await vi.runAllTimersAsync();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(refused).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledTimes(1);
    expect(last()).toEqual({ ...IDLE, expired: true });
  });

  it.each(["limited", "signed-out"] as const)("\"%s\" espera e manda de novo, sem descartar", async (answer) => {
    const { queue, last } = setup();
    const save = vi.fn().mockResolvedValueOnce(answer).mockResolvedValueOnce(answer).mockResolvedValue("saved");
    queue.enqueue(save);
    await vi.advanceTimersByTimeAsync(0);
    expect(last()).toEqual({ ...IDLE, pending: 1, failure: answer });
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]);
    expect(last()?.failure).toBe(answer);
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[1]);
    expect(save).toHaveBeenCalledTimes(3);
    expect(last()).toEqual(IDLE);
  });

  it("devolve a resposta final de cada mudança que sai da fila", async () => {
    const results: [string, unknown][] = [];
    const queue = createSaveQueue<string>(() => {}, { onResult: (item, result) => results.push([item, result]) });
    queue.enqueue(async () => "conflict", "sessão nova");
    queue.enqueue(async () => {}, "série");
    await vi.runAllTimersAsync();
    expect(results).toEqual([
      ["sessão nova", "conflict"],
      ["série", undefined],
    ]);
  });

  it("depois de várias falhas seguidas, a mudança travada pode ser descartada e as outras seguem", async () => {
    const stored: string[][] = [];
    const states: SaveQueueState[] = [];
    const queue = createSaveQueue<string>((state) => states.push(state), {
      onError: () => {},
      onQueueChange: (items) => stored.push(items),
    });
    const stuck = vi.fn(async () => {
      throw new Error("erro do servidor");
    });
    const next = vi.fn(async () => "saved");
    queue.enqueue(stuck, "travada");
    queue.enqueue(next, "seguinte");

    // antes de STUCK_AFTER falhas, descartar não faz nada
    await vi.advanceTimersByTimeAsync(0);
    queue.discardStuck();
    expect(stored.at(-1)).toEqual(["travada", "seguinte"]);

    for (let i = 1; i < STUCK_AFTER; i += 1) await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[i - 1]);
    expect(stuck).toHaveBeenCalledTimes(STUCK_AFTER);
    expect(states.at(-1)).toMatchObject({ failure: "network", stuck: true });

    queue.discardStuck();
    await vi.advanceTimersByTimeAsync(0);
    expect(next).toHaveBeenCalledTimes(1);
    expect(stored.at(-1)).toEqual([]);
    expect(states.at(-1)).toEqual({ ...IDLE, invalid: true });
  });

  it("\"limited\" e \"signed-out\" nunca contam como travada", async () => {
    const { queue, last } = setup();
    queue.enqueue(async () => "limited");
    for (let i = 0; i <= STUCK_AFTER + 1; i += 1) await vi.advanceTimersByTimeAsync(30_000);
    expect(last()).toMatchObject({ failure: "limited", stuck: false });
  });
});
