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
 * Confere carga e repetições já em número. A tela (por `parseSetInput`) e o servidor
 * (por `normalizeSet`) usam a mesma regra, para aceitarem exatamente as mesmas séries.
 */
export const checkSet = (
  load: number,
  reps: number,
  meta: Pick<LoadTypeMeta, "allowZero" | "hasReps">,
): Pick<SetInput, "valid" | "tooBig"> => {
  const tooBig = load > maxLoadFor(meta) || reps > SET_LIMITS.reps;
  const valid =
    Number.isFinite(load) &&
    (meta.allowZero ? load >= 0 : load > 0) &&
    Number.isInteger(reps) &&
    reps > 0 &&
    !tooBig;
  return { valid, tooBig };
};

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
  return { load: loadNum, reps: repsNum, ...checkSet(loadNum, repsNum, meta) };
};
