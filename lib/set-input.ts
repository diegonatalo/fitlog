import type { LoadTypeMeta } from "@/types";

export type SetInput = {
  load: number;
  reps: number;
  valid: boolean;
  /** Carga ou repetições acima do limite (a tela avisa em vez de só travar o botão). */
  tooBig: boolean;
};

/**
 * Tetos de uma série. Sem eles, um número gigante passava no formulário e estourava a
 * coluna `integer` do banco ao salvar.
 */
export const SET_LIMITS = { reps: 1000, load: 2000, minutes: 180 } as const;

/**
 * O teto de minutos que a tela já teve. O servidor ainda aceita até ele: uma série antiga
 * acima do teto de hoje, salva ou esperando na fila de um aparelho, continua válida.
 */
export const SAVED_MINUTES_LIMIT = 86_400;

/** Teto da carga: minutos nos exercícios por tempo, kg ou placas nos demais. */
export const maxLoadFor = (meta: Pick<LoadTypeMeta, "hasReps">, maxMinutes: number = SET_LIMITS.minutes): number =>
  meta.hasReps ? SET_LIMITS.load : maxMinutes;

/**
 * Confere carga e repetições já em número. A tela (por `parseSetInput`) e o servidor
 * (por `normalizeSet`) usam a mesma regra; só o teto de minutos do servidor é maior
 * (SAVED_MINUTES_LIMIT).
 */
export const checkSet = (
  load: number,
  reps: number,
  meta: Pick<LoadTypeMeta, "allowZero" | "hasReps">,
  maxMinutes?: number,
): Pick<SetInput, "valid" | "tooBig"> => {
  const tooBig = load > maxLoadFor(meta, maxMinutes) || reps > SET_LIMITS.reps;
  const valid =
    Number.isFinite(load) &&
    (meta.allowZero ? load >= 0 : load > 0) &&
    Number.isInteger(reps) &&
    reps > 0 &&
    !tooBig;
  return { valid, tooBig };
};

/**
 * O tempo, guardado em minutos, como o texto "minutos:segundos" dos dois campos da tela
 * (0,75 vira "0:45" e 20 vira "20:"); `parseDuration` faz a volta.
 */
export const durationText = (minutes: number): string => {
  const seconds = Math.round(minutes * 60);
  return `${Math.floor(seconds / 60)}:${seconds % 60 || ""}`;
};

/** Os minutos do texto "minutos:segundos"; um lado pode estar vazio. NaN com os dois vazios. */
export const parseDuration = (text: string): number => {
  const [minutes, seconds = ""] = text.split(":");
  if (minutes === "" && seconds === "") return Number.NaN;
  return Number.parseFloat(minutes || "0") + Number.parseFloat(seconds || "0") / 60;
};

/**
 * Reads the load and reps fields of a set. Time-based load types have no
 * reps and count as 1, and their load is a "minutes:seconds" text. Shared by the log form and the edit dialog so both
 * accept exactly the same values.
 */
export const parseSetInput = (
  load: string,
  reps: string,
  meta: Pick<LoadTypeMeta, "allowZero" | "hasReps">,
): SetInput => {
  const loadNum = meta.hasReps ? Number.parseFloat(load) : parseDuration(load);
  const repsNum = meta.hasReps ? Number.parseInt(reps, 10) : 1;
  return { load: loadNum, reps: repsNum, ...checkSet(loadNum, repsNum, meta) };
};
