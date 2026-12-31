import { ACCOUNT_HEADER } from "@/lib/auth-form";
import type { AppData } from "@/lib/schema";

/** A resposta de /api/data: quem é a pessoa e tudo o que a conta guarda. */
export type AccountData = { account: { name: string; email: string }; data: AppData };

/** O intervalo mínimo entre as leituras ao voltar para a tela (hooks/use-data-refresh.ts). */
export const REFRESH_EVERY_MS = 30_000;

/** Até quando esperar a resposta; depois disso, vale como estar sem conexão. */
export const READ_TIMEOUT_MS = 15_000;

/**
 * Lê do servidor os dados desta conta. "signed-out" quando este navegador não está mais nela,
 * e null quando não houve resposta (sem conexão, servidor fora do ar).
 */
export const readAccountData = async (owner: string): Promise<AccountData | "signed-out" | null> => {
  try {
    const response = await fetch("/api/data", {
      headers: { [ACCOUNT_HEADER]: owner },
      cache: "no-store",
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
    });
    if (response.status === 401) return "signed-out";
    return response.ok ? ((await response.json()) as AccountData) : null;
  } catch {
    return null;
  }
};
