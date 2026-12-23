import { useEffect } from "react";
import { authClient } from "@/lib/auth-client";
import { APP_CACHE_NAME } from "@/lib/storage";

/**
 * Apaga as telas do app guardadas para abrir sem sinal (public/sw.js): elas trazem os
 * dados da conta. Chamada ao sair, ao excluir a conta, ao entrar, ao apagar todos os dados
 * e ao retirar o consentimento dos dados de saúde. Nunca lança erro.
 */
export const clearAppCache = async () => {
  try {
    if ("caches" in window) await window.caches.delete(APP_CACHE_NAME);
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
