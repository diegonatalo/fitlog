import { useEffect } from "react";
import { authClient } from "@/lib/auth-client";
import { APP_CACHE_NAME } from "@/lib/storage";

/** As gravações dos dados guardados com as telas, uma de cada vez e na ordem em que foram pedidas. */
let writes: Promise<void> = Promise.resolve();
let writing = 0;

/** Põe uma gravação no cache das telas do app na fila. Nunca lança erro: a cópia é opcional. */
export const writeAppCache = (run: () => Promise<void>) => {
  writing += 1;
  writes = writes
    .then(run)
    .catch(() => undefined)
    .finally(() => {
      writing -= 1;
    });
  return writes;
};

/**
 * Apaga as telas do app guardadas para abrir sem sinal (public/sw.js): elas trazem os
 * dados da conta, e a cópia dos dados fica no mesmo cache. Chamada ao sair, ao excluir a conta, ao entrar, ao apagar todos os dados
 * e ao retirar o consentimento dos dados de saúde. Nunca lança erro.
 */
export const clearAppCache = async () => {
  try {
    if (!("caches" in window)) return;
    await window.caches.delete(APP_CACHE_NAME);
    // uma gravação que já estava a caminho traria a cópia de volta
    if (writing === 0) return;
    await writes;
    await window.caches.delete(APP_CACHE_NAME);
  } catch {
    // sem acesso ao cache: não há o que apagar
  }
};

const clearIfSignedOut = async () => {
  try {
    if (!("caches" in window) || !(await window.caches.has(APP_CACHE_NAME))) return;
    const { data, error } = await authClient.getSession();
    // sem sinal não há resposta: a sessão pode continuar valendo, e as telas ficam
    if (!data && !error) await clearAppCache();
  } catch {
    // sem resposta do servidor ou sem acesso ao cache
  }
};

/**
 * Na tela de entrar: se a sessão acabou, apaga as telas guardadas. O service worker já faz
 * isso quando /entrar é carregada; aqui é para quando se chega nela por dentro do app, sem
 * carregar a página.
 */
export const useClearAppCacheWhenSignedOut = () => {
  useEffect(() => {
    void clearIfSignedOut();
  }, []);
};
