import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RETRY_DELAYS_MS, createSaveQueue, type SaveQueueState } from "@/lib/save-queue";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const setup = () => {
  const states: SaveQueueState[] = [];
  const queue = createSaveQueue((state) => states.push(state), { onError: () => {} });
  const last = () => states.at(-1);
  return { queue, last };
};

describe("createSaveQueue", () => {
  it("salva em ordem, uma de cada vez", async () => {
    const { queue, last } = setup();
    const order: string[] = [];
    queue.enqueue(async () => order.push("salvar série"));
    queue.enqueue(async () => order.push("apagar série"));
    await vi.runAllTimersAsync();
    expect(order).toEqual(["salvar série", "apagar série"]);
    expect(last()).toEqual({ pending: 0, failed: false, conflict: false, full: false });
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
    expect(last()).toEqual({ pending: 2, failed: true, conflict: false, full: false });
    expect(order).toEqual([]);

    // segunda falha: a espera cresce
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]);
    expect(last()?.failed).toBe(true);

    online = true;
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[1]);
    expect(order).toEqual(["série 1", "série 2"]);
    expect(last()).toEqual({ pending: 0, failed: false, conflict: false, full: false });
  });

  it("\"Tentar de novo\" não espera a próxima tentativa", async () => {
    const { queue, last } = setup();
    const save = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    queue.enqueue(save);
    await vi.advanceTimersByTimeAsync(0);
    expect(last()?.failed).toBe(true);
    queue.retryNow();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(2);
    expect(last()).toEqual({ pending: 0, failed: false, conflict: false, full: false });
  });

  it("conflito avisa e segue com a fila", async () => {
    const { queue, last } = setup();
    const next = vi.fn(async () => {});
    queue.enqueue(async () => "conflict");
    queue.enqueue(next);
    await vi.runAllTimersAsync();
    expect(next).toHaveBeenCalled();
    expect(last()).toEqual({ pending: 0, failed: false, conflict: true, full: false });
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
    expect(states.at(-1)).toEqual({ pending: 0, failed: false, conflict: false, full: true });
  });
});
