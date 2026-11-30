import { useState } from "react";
import type { PendingStorage } from "@/hooks/use-workout-store";
import { readPending } from "@/lib/pending-saves";
import { PENDING_SAVES_KEY } from "@/lib/storage";

/*
 * A fila de mudanças não salvas no localStorage. Toda leitura e escrita fica em try/catch:
 * em janela anônima, com o armazenamento cheio ou bloqueado, o app segue funcionando
 * (só não guarda a fila entre visitas).
 */

/** Apaga a fila guardada (ao sair ou excluir a conta, para não ficar nada no aparelho). */
export const clearPendingSaves = () => {
  try {
    localStorage.removeItem(PENDING_SAVES_KEY);
  } catch {
    // sem acesso ao armazenamento: não há o que apagar
  }
};

/** A fila desta conta no navegador. A de outra conta é apagada em vez de reaplicada. */
const pendingStorageFor = (owner: string): PendingStorage => ({
  load() {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(PENDING_SAVES_KEY);
      if (raw === null) return [];
      const ops = readPending(JSON.parse(raw), owner);
      if (ops.length === 0) clearPendingSaves();
      return ops;
    } catch {
      clearPendingSaves();
      return [];
    }
  },
  save(ops) {
    try {
      if (ops.length === 0) localStorage.removeItem(PENDING_SAVES_KEY);
      else localStorage.setItem(PENDING_SAVES_KEY, JSON.stringify({ owner, ops }));
    } catch {
      // armazenamento cheio ou bloqueado: a fila continua na memória
    }
  },
});

/** O armazenamento da fila desta conta, estável entre renderizações. */
export const usePendingStorage = (owner: string): PendingStorage => {
  const [storage] = useState(() => pendingStorageFor(owner));
  return storage;
};
