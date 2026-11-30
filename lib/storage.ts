import type { ThemeColors } from "@/lib/theme";

/**
 * O que fica no navegador: o tema e, só enquanto não chegam ao banco, as mudanças
 * ainda não salvas (sem sinal na academia). Treinos, séries e o resto moram no
 * banco, ligados à conta (veja `lib/db/schema.ts`).
 */
export const THEME_KEY = "fitlog:theme:v1";

/** Mudanças ainda não salvas, com a conta dona delas. Sai do navegador assim que chegam ao banco. */
export const PENDING_SAVES_KEY = "fitlog:pending-saves:v1";

/** Cor da barra do navegador em cada tema (fundo do app). */
export const THEME_COLORS: ThemeColors = { dark: "#0b0d10", light: "#f3f4ef" };

/** Ids gerados no navegador, para a tela atualizar antes de o servidor responder. */
export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
