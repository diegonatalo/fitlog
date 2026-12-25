import { REST_SKIPPED_KEY } from "@/lib/storage";

export const DEFAULT_REST_SECONDS = 90;
export const MIN_REST_SECONDS = 15;
export const MAX_REST_SECONDS = 600;
export const REST_STEP_SECONDS = 15;
export const REST_PRESETS = [60, 90, 120, 180];

/** Keeps a rest duration a whole number of seconds inside the allowed range. */
export function clampRest(seconds: number): number {
  if (!Number.isFinite(seconds)) return DEFAULT_REST_SECONDS;
  return Math.min(
    MAX_REST_SECONDS,
    Math.max(MIN_REST_SECONDS, Math.round(seconds)),
  );
}

/**
 * O início do descanso a retomar quando a sessão é aberta de novo (a página recarregou, por
 * exemplo): o horário da última série, se o descanso dela ainda não acabou nem foi pulado.
 */
export function restToResume(
  lastSetAt: number | undefined,
  seconds: number,
  skippedAt: number | null,
  now: number,
): number | null {
  if (lastSetAt === undefined || (skippedAt !== null && lastSetAt <= skippedAt)) return null;
  const elapsed = now - lastSetAt;
  return elapsed >= 0 && elapsed < seconds * 1000 ? lastSetAt : null;
}

/** Quando a pessoa pulou o descanso nesta aba, ou null. */
export function readRestSkipped(): number | null {
  try {
    return Number(sessionStorage.getItem(REST_SKIPPED_KEY)) || null;
  } catch {
    return null;
  }
}

export function saveRestSkipped(now: number) {
  try {
    sessionStorage.setItem(REST_SKIPPED_KEY, String(now));
  } catch {
    // sem acesso ao armazenamento: o descanso pulado só pode voltar ao recarregar
  }
}
