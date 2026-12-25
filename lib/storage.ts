import type { ThemeColors } from "@/lib/theme";

/**
 * O que fica no navegador: o tema e, só enquanto não chegam ao banco, as mudanças
 * ainda não salvas (sem sinal na academia); e, só nesta aba, o rascunho do treino que está
 * sendo montado e o descanso pulado. Treinos, séries e o resto moram no
 * banco, ligados à conta (veja `lib/db/schema.ts`).
 */
export const THEME_KEY = "fitlog:theme:v1";

/**
 * Mudanças ainda não salvas, com a conta dona delas, uma fila por aba
 * (`fitlog:pending-saves:v1:<aba>`): uma aba nunca grava nem apaga a fila de outra.
 * Sai do navegador assim que chega ao banco.
 */
export const PENDING_SAVES_KEY = "fitlog:pending-saves:v1";

/** A chave da fila de uma aba (`""`: a chave única das versões antigas). */
export const pendingSavesKey = (tabId: string) => (tabId ? `${PENDING_SAVES_KEY}:${tabId}` : PENDING_SAVES_KEY);

/**
 * A aba dona de uma chave da fila: o id, `""` para a chave de uma aba só das versões
 * antigas (`fitlog:pending-saves:v1`), ou `null` se a chave não é da fila.
 */
export const pendingSavesTab = (key: string): string | null => {
  if (key === PENDING_SAVES_KEY) return "";
  const prefix = `${PENDING_SAVES_KEY}:`;
  return key.startsWith(prefix) && key.length > prefix.length ? key.slice(prefix.length) : null;
};

/**
 * O cache do service worker com as telas do app (`/app`), para abrir sem sinal. Elas
 * trazem os dados da pessoa, então ele é apagado ao sair ou excluir a conta, ao apagar
 * todos os dados ou retirar o consentimento de saúde, quando a sessão acaba e quando uma
 * conta entra (hooks/use-app-cache.ts e public/sw.js). Tem de ser igual ao `APP_CACHE` de `public/sw.js` (conferido em `lib/storage.test.ts`).
 */
export const APP_CACHE_NAME = "fitlog-app-v3";

/**
 * Onde ficam, nesse mesmo cache, os dados da conta com o que este aparelho já salvou: a tela
 * guardada traz os de quando foi aberta (hooks/use-app-data.ts). O service worker não guarda
 * nem entrega endereço com `?`, então este nunca abre como página.
 */
export const KEPT_DATA_PATH = "/app?dados";

/** O atributo que o service worker põe no `<html>` das telas que guarda (`KEPT_PAGE` em `public/sw.js`). */
export const KEPT_PAGE_ATTRIBUTE = "data-kept-page";

/** O id desta aba (no sessionStorage, que sobrevive a recarregar e é só desta aba). */
export const TAB_ID_KEY = "fitlog:tab-id:v1";

/** O treino que está sendo montado e ainda não foi salvo (no sessionStorage; lib/workout-draft.ts). */
export const WORKOUT_DRAFT_KEY = "fitlog:workout-draft:v1";

/** Quando a pessoa pulou o descanso, para ele não voltar ao recarregar (no sessionStorage; lib/rest.ts). */
export const REST_SKIPPED_KEY = "fitlog:rest-skipped:v1";

/** Cor da barra do navegador em cada tema (fundo do app). */
export const THEME_COLORS: ThemeColors = { dark: "#0b0d10", light: "#f3f4ef" };

/** Ids gerados no navegador, para a tela atualizar antes de o servidor responder. */
export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
