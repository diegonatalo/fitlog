import { useCallback, useEffect, useRef, useState } from "react";
import { writeAppCache } from "@/hooks/use-app-cache";
import { applyPending, type PendingOp } from "@/lib/pending-saves";
import type { AppData } from "@/lib/schema";
import { APP_CACHE_NAME, KEPT_DATA_PATH, KEPT_PAGE_ATTRIBUTE } from "@/lib/storage";

/*
 * Os dados para abrir o app sem sinal. A tela guardada pelo service worker traz os dados de
 * quando foi aberta com internet; o que a pessoa salvou depois já saiu da fila de mudanças e
 * não está em lugar nenhum do aparelho (um treino começado com sinal, por exemplo). Por isso
 * os dados mais novos ficam guardados à parte, no mesmo cache das telas: o que o servidor
 * mandou da última vez, com cada mudança que ele aceitou deste aparelho por cima. O que ainda
 * não foi salvo continua na fila (hooks/use-pending-storage.ts) e vai por cima disto.
 *
 * Estando no cache das telas, some junto com elas, inclusive quando quem apaga é o service
 * worker. Sem cache no navegador, ou se ele falhar, valem os dados da tela.
 */

type Kept = { owner: string; data: AppData };

type Opened = { data: AppData; fromCopy: boolean };

const keep = (cache: Cache, kept: Kept) =>
  cache.put(KEPT_DATA_PATH, new Response(JSON.stringify(kept), { headers: { "content-type": "application/json" } }));

/** Os dados guardados desta conta, ou null. */
const readKept = async (cache: Cache, owner: string) => {
  const kept = (await (await cache.match(KEPT_DATA_PATH))?.json()) as Kept | undefined;
  return kept?.owner === owner ? kept.data : null;
};

/** Guarda os dados que acabaram de chegar do servidor. */
export const keepAppData = (owner: string, data: AppData) =>
  writeAppCache(async () => {
    if (!("caches" in window)) return;
    const cache = await window.caches.open(APP_CACHE_NAME);
    try {
      await keep(cache, { owner, data });
    } catch {
      // sem espaço: uma cópia velha enganaria mais do que nenhuma
      await cache.delete(KEPT_DATA_PATH);
    }
  });

/**
 * Põe uma mudança já salva nos dados guardados. Sem dados guardados (apagados ao apagar tudo
 * ou ao retirar o consentimento, por exemplo), não guarda nada: isso é só para quando o app
 * abre com internet.
 */
export const keepSaved = (owner: string, op: PendingOp) =>
  writeAppCache(async () => {
    if (!("caches" in window) || !(await window.caches.has(APP_CACHE_NAME))) return;
    const cache = await window.caches.open(APP_CACHE_NAME);
    const data = await readKept(cache, owner);
    if (data) await keep(cache, { owner, data: applyPending(data, [op]) });
  });

/** Troca os dados guardados pelos que o servidor acabou de mandar. Sem dados guardados, não guarda nada, como em `keepSaved`. */
export const keepFresh = (owner: string, data: AppData) =>
  writeAppCache(async () => {
    if (!("caches" in window) || !(await window.caches.has(APP_CACHE_NAME))) return;
    const cache = await window.caches.open(APP_CACHE_NAME);
    if (await readKept(cache, owner)) await keep(cache, { owner, data });
  });

/**
 * Os dados com que o app abre: os da tela, quando ela veio do servidor (e aí são guardados),
 * ou os guardados, quando a tela é uma cópia (`fromCopy`).
 */
export const openAppData = async (owner: string, fromPage: AppData): Promise<Opened> => {
  const root = document.documentElement;
  const isCopy = root.hasAttribute(KEPT_PAGE_ATTRIBUTE);
  // só vale para a página carregada: voltando ao app por um link, os dados são novos
  root.removeAttribute(KEPT_PAGE_ATTRIBUTE);
  if (!isCopy) {
    void keepAppData(owner, fromPage);
    return { data: fromPage, fromCopy: false };
  }
  try {
    const cache = await window.caches.open(APP_CACHE_NAME);
    return { data: { ...fromPage, ...(await readKept(cache, owner)) }, fromCopy: true };
  } catch {
    return { data: fromPage, fromCopy: true };
  }
};

/** Os dados para montar o app (`opening`, null até saber quais são) e o que chamar a cada mudança salva. */
export const useAppData = (owner: string, fromPage: AppData) => {
  const [opening, setOpening] = useState<Opened | null>(null);
  const opened = useRef(false);
  useEffect(() => {
    // uma vez só: o Next esconde e mostra o app de novo, e os dados da tela já são velhos
    if (opened.current) return;
    opened.current = true;
    void openAppData(owner, fromPage).then(setOpening);
  }, [owner, fromPage]);
  const onSaved = useCallback((op: PendingOp) => keepSaved(owner, op), [owner]);
  return { opening, onSaved };
};
