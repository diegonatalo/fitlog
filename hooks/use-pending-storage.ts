import { useState } from "react";
import type { PendingStorage } from "@/hooks/use-workout-store";
import { readPending, type PendingOp } from "@/lib/pending-saves";
import { PENDING_SAVES_KEY, TAB_ID_KEY, pendingSavesKey, pendingSavesTab, uid } from "@/lib/storage";

/*
 * A fila de mudanças não salvas no localStorage, uma por aba. Cada aba grava e apaga
 * só a própria chave, então uma aba salvando nunca apaga o que outra ainda não mandou.
 *
 * Cada aba segura uma trava (Web Locks) com o próprio id enquanto está aberta, mesmo
 * em segundo plano ou congelada. A fila de uma aba só é adotada por outra quando a
 * trava dela fica livre, ou seja, quando a aba fechou ou recarregou. Quem adota pega
 * a trava da aba fechada antes de ler, então duas abas nunca adotam a mesma fila, e
 * uma aba viva nunca tem a fila reenviada por outra.
 *
 * Recarregar troca o id da aba: a página nova adota a fila do id anterior (guardado
 * no sessionStorage) assim que a trava dele fica livre. Uma aba duplicada copia o
 * sessionStorage, mas não consegue a trava da aba original, que continua viva.
 *
 * Sem Web Locks (navegador antigo), não dá para saber se outra aba está viva: a aba
 * fica com o id do sessionStorage e só recupera a própria fila ao recarregar.
 *
 * Toda leitura e escrita fica em try/catch: em janela anônima, com o armazenamento
 * cheio ou bloqueado, o app segue funcionando (só não guarda a fila entre visitas).
 */

/** De quanto em quanto tempo uma aba procura filas de abas que fecharam. */
export const ADOPT_EVERY_MS = 5_000;

type Locks = {
  request: (
    name: string,
    options: { ifAvailable?: boolean },
    callback: (lock: unknown) => Promise<void> | void,
  ) => Promise<unknown>;
};

/** O que a fila usa do navegador (trocado por versões falsas nos testes). */
export type PendingEnv = {
  local: Storage;
  session: Storage;
  locks?: Locks;
  newId?: () => string;
  every?: (ms: number, run: () => void) => () => void;
};

const lockName = (tabId: string) => `${PENDING_SAVES_KEY}:lock:${tabId}`;

/** As chaves de fila guardadas neste navegador, com a aba de cada uma. */
const pendingTabs = (local: Storage) => {
  const tabs: string[] = [];
  for (let i = 0; i < local.length; i += 1) {
    const tab = pendingSavesTab(local.key(i) ?? "");
    if (tab !== null) tabs.push(tab);
  }
  return tabs;
};

/** Apaga todas as filas guardadas (ao sair ou excluir a conta, para não ficar nada no aparelho). */
export const clearPendingSaves = () => {
  try {
    for (const tab of pendingTabs(localStorage)) localStorage.removeItem(pendingSavesKey(tab));
  } catch {
    // sem acesso ao armazenamento: não há o que apagar
  }
};

/** Quantas mudanças desta conta estão guardadas neste navegador, nas filas de todas as abas. */
export const countPendingSaves = (owner: string) => {
  try {
    return pendingTabs(localStorage).reduce(
      (total, tab) => total + readPending(JSON.parse(localStorage.getItem(pendingSavesKey(tab)) ?? "null"), owner).length,
      0,
    );
  } catch {
    return 0;
  }
};

const browserEnv = (): PendingEnv | null => {
  if (typeof window === "undefined") return null;
  try {
    return {
      local: window.localStorage,
      session: window.sessionStorage,
      locks: typeof navigator !== "undefined" && navigator.locks ? navigator.locks : undefined,
    };
  } catch {
    return null;
  }
};

const defaultEvery = (ms: number, run: () => void) => {
  const timer = setInterval(run, ms);
  return () => clearInterval(timer);
};

/** A fila desta aba e desta conta no navegador. A de outra conta é apagada em vez de reaplicada. */
export const createPendingStorage = (owner: string, getEnv: () => PendingEnv | null = browserEnv): PendingStorage => {
  let env: PendingEnv | null = null;
  let tabId: string | null = null;
  /** O id desta aba antes de recarregar, cuja fila é a primeira a adotar. */
  let previous: string | null = null;
  /** Se esta aba já pode gravar a própria chave (segura a trava, ou não há travas). */
  let held = false;
  let ownRestored = false;
  /** O que falta salvar nesta aba, como foi gravado por último. */
  let current: PendingOp[] = [];
  /** Uma gravação feita antes de a aba ter a trava, que espera por ela. */
  let waiting: PendingOp[] | null = null;

  const setup = () => {
    if (env) return env;
    env = getEnv();
    if (!env) return null;
    try {
      previous = env.session.getItem(TAB_ID_KEY) || null;
    } catch {
      previous = null;
    }
    if (env.locks) {
      tabId = (env.newId ?? uid)();
    } else {
      tabId = previous ?? (env.newId ?? uid)();
      held = true;
    }
    try {
      env.session.setItem(TAB_ID_KEY, tabId);
    } catch {
      // sem sessionStorage: a aba recarregada não acha a própria fila, que fica para quem adotar
    }
    return env;
  };

  /** Grava a fila desta aba; `false` se o navegador não deixou. */
  const write = (ops: PendingOp[]) => {
    if (!env || tabId === null) return false;
    try {
      const key = pendingSavesKey(tabId);
      if (ops.length === 0) env.local.removeItem(key);
      else env.local.setItem(key, JSON.stringify({ owner, ops }));
      return true;
    } catch {
      return false;
    }
  };

  /** A fila guardada numa chave, se for desta conta e estiver inteira. */
  const read = (tab: string): PendingOp[] => {
    try {
      const raw = env?.local.getItem(pendingSavesKey(tab));
      return raw ? readPending(JSON.parse(raw), owner) : [];
    } catch {
      return [];
    }
  };

  const remove = (tab: string) => {
    try {
      env?.local.removeItem(pendingSavesKey(tab));
    } catch {
      // fica para a próxima tentativa
    }
  };

  /**
   * Leva a fila de uma aba fechada para esta: grava aqui antes de apagar lá, para
   * nada se perder se esta aba fechar no meio. Sem conseguir gravar, deixa a fila
   * onde está, para outra aba adotar.
   */
  const take = (tab: string, restore: (ops: PendingOp[]) => void) => {
    let exists = false;
    try {
      exists = env?.local.getItem(pendingSavesKey(tab)) != null;
    } catch {
      return;
    }
    if (!exists) return;
    const ops = read(tab);
    if (ops.length > 0) {
      const next = [...current, ...ops];
      if (!write(next)) return;
      current = next;
    }
    remove(tab);
    if (ops.length > 0) restore(ops);
  };

  return {
    start(restore, onReady) {
      const browser = setup();
      if (!browser || tabId === null) {
        onReady();
        return () => {};
      }
      const own = tabId;
      let stopped = false;

      if (!browser.locks) {
        // sem travas: só a fila desta aba, que volta ao recarregar
        if (!ownRestored) {
          ownRestored = true;
          current = read(own);
          if (current.length === 0) remove(own);
          if (current.length > 0) restore(current);
        }
        onReady();
        return () => {};
      }
      const locks = browser.locks;

      const adoptAll = async () => {
        if (stopped || !held) return;
        const tabs = new Set(previous === null ? [] : [previous]);
        previous = null;
        try {
          for (const tab of pendingTabs(browser.local)) tabs.add(tab);
        } catch {
          return;
        }
        tabs.delete(own);
        await Promise.all(
          [...tabs].map((tab) =>
            locks
              .request(lockName(tab), { ifAvailable: true }, (lock) => {
                // trava ocupada: a aba está aberta e manda a própria fila
                if (lock && !stopped) take(tab, restore);
              })
              .catch(() => {}),
          ),
        );
      };

      let release = () => {};
      void locks
        .request(lockName(own), {}, (lock) => {
          if (!lock || stopped) return;
          held = true;
          if (waiting) {
            write(waiting);
            waiting = null;
          }
          void adoptAll().then(onReady);
          // segura a trava enquanto a aba estiver aberta
          return new Promise<void>((resolve) => {
            release = resolve;
          });
        })
        .catch(onReady);

      const stopTimer = (browser.every ?? defaultEvery)(ADOPT_EVERY_MS, () => void adoptAll());
      return () => {
        // continua gravando a própria chave: o que a fila ainda mandar não volta a ser reenviado
        stopped = true;
        stopTimer();
        release();
      };
    },
    save(ops) {
      if (!setup()) return;
      current = ops;
      if (held) write(ops);
      else waiting = ops;
    },
  };
};

/** O armazenamento da fila desta conta, estável entre renderizações. */
export const usePendingStorage = (owner: string): PendingStorage => {
  const [storage] = useState(() => createPendingStorage(owner));
  return storage;
};
