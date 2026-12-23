import { afterEach, describe, expect, it, vi } from "vitest";
import { clearPendingSaves, createPendingStorage, type PendingEnv } from "@/hooks/use-pending-storage";
import type { PendingOp } from "@/lib/pending-saves";
import { PENDING_SAVES_KEY, TAB_ID_KEY, pendingSavesKey } from "@/lib/storage";

/** Um Storage na memória (cada aba tem o seu sessionStorage; o localStorage é do navegador). */
class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  setItem(key: string, value: string) {
    this.items.set(key, String(value));
  }
}

/** Web Locks na memória: uma trava por nome, com fila de espera, como no navegador. */
const memoryLocks = () => {
  const held = new Set<string>();
  const waiting = new Map<string, (() => void)[]>();
  const grant = async (name: string, callback: (lock: unknown) => Promise<void> | void) => {
    held.add(name);
    await Promise.resolve(); // como no navegador, a trava chega depois
    try {
      await callback({ name });
    } finally {
      held.delete(name);
      waiting.get(name)?.shift()?.();
    }
  };
  return {
    held,
    request(name: string, options: { ifAvailable?: boolean }, callback: (lock: unknown) => Promise<void> | void) {
      if (!held.has(name)) return grant(name, callback);
      if (options.ifAvailable) return Promise.resolve().then(() => callback(null));
      return new Promise<void>((resolve) => {
        const queue = waiting.get(name) ?? [];
        queue.push(() => void grant(name, callback).then(resolve));
        waiting.set(name, queue);
      });
    },
  };
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const op = (load: number): PendingOp => ({
  method: "saveSet",
  args: [{ id: `s${load}`, exerciseId: "supino-reto", loadType: "weight", load, reps: 10, createdAt: 1 }],
});

let ids = 0;

/** O navegador: um localStorage e uma trava para todas as abas. */
const browser = () => {
  const local = new MemoryStorage();
  const locks = memoryLocks();
  const ticks: (() => void)[] = [];
  /** Uma aba (com o próprio sessionStorage, ou o de antes de recarregar). */
  const tab = (owner = "ana", session = new MemoryStorage(), withLocks = true) => {
    const env: PendingEnv = {
      local,
      session,
      locks: withLocks ? locks : undefined,
      newId: () => `aba${(ids += 1)}`,
      every: (_, run) => {
        ticks.push(run);
        return () => ticks.splice(ticks.indexOf(run), 1);
      },
    };
    const storage = createPendingStorage(owner, () => env);
    const restored: PendingOp[] = [];
    /** O que já tinha voltado quando a aba ficou pronta (null: ainda não ficou). */
    let atReady: PendingOp[] | null = null;
    const stop = storage.start(
      (ops) => restored.push(...ops),
      () => {
        atReady = [...restored];
      },
    );
    return { storage, restored, stop, session, atReady: () => atReady };
  };
  /** O tempo passa: cada aba procura filas de abas fechadas. */
  const tick = async () => {
    for (const run of [...ticks]) run();
    await flush();
  };
  return { local, locks, tab, tick };
};

const queues = (local: Storage) =>
  Object.fromEntries(
    Array.from({ length: local.length }, (_, i) => local.key(i) as string)
      .filter((key) => key.startsWith(PENDING_SAVES_KEY))
      .map((key) => [key, JSON.parse(local.getItem(key) as string).ops.length]),
  );

afterEach(() => {
  localStorage.clear();
});

describe("fila guardada por aba", () => {
  it("cada aba grava e apaga só a própria fila", async () => {
    const { local, tab } = browser();
    const a = tab();
    const b = tab();
    await flush();
    a.storage.save([op(1)]);
    b.storage.save([op(2), op(3)]);
    expect(Object.values(queues(local)).sort()).toEqual([1, 2]);
    // a aba B salvou tudo: a fila da aba A continua lá
    b.storage.save([]);
    expect(Object.values(queues(local))).toEqual([1]);
  });

  it("não adota a fila de uma aba que continua aberta", async () => {
    const { tab, tick } = browser();
    const a = tab();
    await flush();
    a.storage.save([op(1)]);
    const c = tab();
    await flush();
    await tick();
    expect(c.restored).toEqual([]);
  });

  it("adota a fila de uma aba que fechou, uma vez só, mesmo com várias abas abertas", async () => {
    const { local, tab, tick } = browser();
    const a = tab();
    const b = tab();
    const c = tab();
    await flush();
    a.storage.save([op(1), op(2)]);
    a.stop();
    await flush();
    await tick();
    expect([...b.restored, ...c.restored]).toEqual([op(1), op(2)]);
    // a fila passou para a aba que adotou, e a da aba fechada saiu
    expect(Object.values(queues(local))).toEqual([2]);
  });

  it("ao recarregar, a aba recupera a própria fila", async () => {
    const { local, tab } = browser();
    const before = tab();
    await flush();
    before.storage.save([op(1)]);
    before.stop(); // a página antiga some e solta a trava
    await flush();
    const after = tab("ana", before.session);
    await flush();
    expect(after.restored).toEqual([op(1)]);
    expect(after.session.getItem(TAB_ID_KEY)).not.toBe(null);
    expect(Object.values(queues(local))).toEqual([1]);
  });

  it("só fica pronta depois de recuperar a fila de antes, com ou sem Web Locks", async () => {
    for (const withLocks of [true, false]) {
      const { tab } = browser();
      const before = tab("ana", new MemoryStorage(), withLocks);
      await flush();
      expect(before.atReady()).toEqual([]);
      before.storage.save([op(1)]);
      before.stop();
      await flush();
      const after = tab("ana", before.session, withLocks);
      await flush();
      expect(after.atReady()).toEqual([op(1)]);
    }
  });

  it("sem acesso ao armazenamento, fica pronta na hora", () => {
    const onReady = vi.fn();
    createPendingStorage("ana", () => null).start(vi.fn(), onReady);
    expect(onReady).toHaveBeenCalledOnce();
  });

  it("uma aba duplicada (mesmo sessionStorage) não pega a fila da original, que segue aberta", async () => {
    const { tab, tick } = browser();
    const original = tab();
    await flush();
    original.storage.save([op(1)]);
    const copy = new MemoryStorage();
    copy.setItem(TAB_ID_KEY, original.session.getItem(TAB_ID_KEY) as string);
    const duplicate = tab("ana", copy);
    await flush();
    await tick();
    expect(duplicate.restored).toEqual([]);
  });

  it("apaga sem reaplicar a fila de outra conta ou estragada", async () => {
    const { local, tab } = browser();
    local.setItem(pendingSavesKey("fechada"), JSON.stringify({ owner: "bia", ops: [op(1)] }));
    local.setItem(pendingSavesKey("quebrada"), "{");
    const a = tab("ana");
    await flush();
    expect(a.restored).toEqual([]);
    expect(queues(local)).toEqual({});
  });

  it("adota a fila única das versões antigas", async () => {
    const { local, tab } = browser();
    local.setItem(PENDING_SAVES_KEY, JSON.stringify({ owner: "ana", ops: [op(1)] }));
    const a = tab();
    await flush();
    expect(a.restored).toEqual([op(1)]);
    expect(local.getItem(PENDING_SAVES_KEY)).toBeNull();
  });

  it("sem conseguir gravar a fila adotada, deixa a original onde está", async () => {
    const { local, tab } = browser();
    local.setItem(pendingSavesKey("fechada"), JSON.stringify({ owner: "ana", ops: [op(1)] }));
    const setItem = vi.spyOn(local, "setItem").mockImplementation(() => {
      throw new Error("cheio");
    });
    const a = tab();
    await flush();
    expect(a.restored).toEqual([]);
    expect(local.getItem(pendingSavesKey("fechada"))).not.toBeNull();
    setItem.mockRestore();
  });

  it("o que muda antes de a aba ter a trava é gravado quando ela chega", async () => {
    const { local, locks, tab } = browser();
    const a = tab();
    a.storage.save([op(1)]); // ainda sem a trava (o pedido é assíncrono)
    expect(queues(local)).toEqual({});
    await flush();
    expect(locks.held.size).toBe(1);
    expect(Object.values(queues(local))).toEqual([1]);
  });

  it("sem Web Locks, fica com o id da aba e recupera só a própria fila ao recarregar", async () => {
    const { local, tab } = browser();
    local.setItem(pendingSavesKey("outra"), JSON.stringify({ owner: "ana", ops: [op(9)] }));
    const before = tab("ana", new MemoryStorage(), false);
    before.storage.save([op(1)]);
    const after = tab("ana", before.session, false);
    expect(after.restored).toEqual([op(1)]);
    expect(local.getItem(pendingSavesKey("outra"))).not.toBeNull();
  });
});

describe("clearPendingSaves", () => {
  it("apaga as filas de todas as abas e mais nada", () => {
    localStorage.setItem(pendingSavesKey("a"), "x");
    localStorage.setItem(PENDING_SAVES_KEY, "x");
    localStorage.setItem("fitlog:theme:v1", "dark");
    clearPendingSaves();
    expect(localStorage.length).toBe(1);
    expect(localStorage.getItem("fitlog:theme:v1")).toBe("dark");
  });
});
