import type { LoadTypeMeta } from "@/types";

export type SetInput = {
  load: number;
  reps: number;
  valid: boolean;
  /** Carga ou repetições acima do limite (a tela avisa em vez de só travar o botão). */
  tooBig: boolean;
};

/**
 * Tetos de uma série, iguais na tela e no servidor. Sem eles, um número gigante
 * passava no formulário e estourava a coluna `integer` do banco ao salvar.
 */
export const SET_LIMITS = { reps: 1000, load: 2000, seconds: 86_400 } as const;

/** Teto da carga: segundos nos exercícios por tempo, kg ou placas nos demais. */
export const maxLoadFor = (meta: Pick<LoadTypeMeta, "hasReps">): number =>
  meta.hasReps ? SET_LIMITS.load : SET_LIMITS.seconds;

/**
 * Reads the load and reps fields of a set. Time-based load types have no
 * reps and count as 1. Shared by the log form and the edit dialog so both
 * accept exactly the same values.
 */
export const parseSetInput = (
  load: string,
  reps: string,
  meta: Pick<LoadTypeMeta, "allowZero" | "hasReps">,
): SetInput => {
  const loadNum = Number.parseFloat(load);
  const repsNum = meta.hasReps ? Number.parseInt(reps, 10) : 1;
  const tooBig = loadNum > maxLoadFor(meta) || repsNum > SET_LIMITS.reps;
  const valid =
    Number.isFinite(loadNum) &&
    (meta.allowZero ? loadNum >= 0 : loadNum > 0) &&
    Number.isInteger(repsNum) &&
    repsNum > 0 &&
    !tooBig;
  return { load: loadNum, reps: repsNum, valid, tooBig };
};
