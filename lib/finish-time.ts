import type { WorkoutSession } from "@/types";
import { dateKey } from "./dates";
import { formatTime } from "./format";

/** Por quanto tempo depois do término o treino pode ser reaberto: conserta um toque por engano. */
export const REOPEN_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Se a sessão terminou há pouco tempo e ainda pode voltar a ficar em andamento. */
export const canReopen = ({ finishedAt }: Pick<WorkoutSession, "finishedAt">, now: number): boolean =>
  finishedAt !== null && now - finishedAt < REOPEN_WINDOW_MS;

/** O instante, no horário local, como o valor de um campo `datetime-local`. */
export const toTimeInput = (ts: number): string => {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dateKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/**
 * Lê o término corrigido do campo: não pode ser antes do início nem no futuro. O campo só
 * vai até o minuto, então o próprio minuto do início vale como o início.
 */
export const readFinishTime = (value: string, startedAt: number, now: number): { at: number } | { error: string } => {
  const typed = new Date(value).getTime();
  if (Number.isNaN(typed)) return { error: "Informe o dia e a hora do término." };
  if (value < toTimeInput(startedAt)) {
    return { error: `O término não pode ser antes do início (${formatTime(startedAt)}).` };
  }
  if (typed > now) return { error: "O término não pode ser no futuro." };
  return { at: Math.max(typed, startedAt) };
};
