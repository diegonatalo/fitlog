import { removeWorkoutFromSchedule } from "@/lib/schedule";
import type { AppData } from "@/lib/schema";
import { same } from "@/lib/three-way";
import type { Schedule } from "@/types";

/*
 * "Apagar todos os dados" e retirar o consentimento de saúde, pedidos sem sinal, chegam ao
 * servidor horas ou dias depois. Até lá, a pessoa pode ter registrado coisas novas em outro
 * aparelho: só sai o que já existia no pedido.
 */

/**
 * Quando a pessoa pediu e quando o pedido foi enviado, os dois no relógio do aparelho. A
 * autorização dos dados de saúde vai com as mesmas duas horas (`consentTime`).
 */
export type EraseRequest = {
  requestedAt: number;
  sentAt: number;
};

export type ClearRequest = EraseRequest & {
  /** A agenda na tela na hora do pedido: os planos não têm data de criação. */
  schedule: Schedule;
};

/** Um pedido que chega antes disso é imediato, e apaga tudo. */
export const CLEAR_NOW_MS = 60_000;

/**
 * Até quando um registro tem de ter sido criado para sair, ou null para apagar tudo. A espera
 * é medida no aparelho e descontada da hora do servidor, porque o relógio do aparelho pode
 * estar errado. Se ele está adiantado, vale a hora dele, que é a dos registros feitos nele.
 */
export const clearCutoff = ({ requestedAt, sentAt }: EraseRequest, now: number): number | null => {
  const waited = sentAt - requestedAt;
  return waited < CLEAR_NOW_MS ? null : Math.max(requestedAt, now - waited);
};

/** A agenda sem o que já estava nela no pedido e sem os treinos que não existem mais. */
export const clearSchedule = (before: Schedule, current: Schedule, workoutIds: Iterable<string>): Schedule => {
  const days = new Map(before.days.map((day) => [day.date, day]));
  const rules = new Map(before.rules.map((rule) => [rule.id, rule]));
  const left = {
    days: current.days.filter((day) => !same(day, days.get(day.date))),
    rules: current.rules.filter((rule) => !same(rule, rules.get(rule.id))),
  };
  const exists = new Set(workoutIds);
  const gone = new Set(
    [...left.days, ...left.rules].flatMap(({ plan }) =>
      plan.type === "workout" && !exists.has(plan.workoutId) ? [plan.workoutId] : [],
    ),
  );
  return [...gone].reduce(removeWorkoutFromSchedule, left);
};

/**
 * O perfil e a autorização dos dados de saúde depois do pedido. A autorização fica se foi dada
 * depois ou se há cardio novo, que não existe sem ela; o perfil, que não tem data, só fica no
 * primeiro caso.
 */
export const keepHealth = <P, C extends number | Date>(
  health: { cardioProfile: P | null; healthConsentAt: C | null },
  hasNewCardio: boolean,
  cutoff: number,
) => {
  const consentIsNew = health.healthConsentAt !== null && health.healthConsentAt.valueOf() > cutoff;
  return {
    cardioProfile: consentIsNew ? health.cardioProfile : null,
    healthConsentAt: consentIsNew || hasNewCardio ? health.healthConsentAt : null,
  };
};

/** Os dados da conta depois de retirar o consentimento, com a mesma regra do servidor. */
export const revokeOlder = (data: AppData, cutoff: number): AppData => {
  const cardioSessions = data.cardioSessions.filter((s) => s.createdAt > cutoff);
  return { ...data, cardioSessions, ...keepHealth(data, cardioSessions.length > 0, cutoff) };
};

/**
 * Os dados da conta depois do pedido, com a mesma regra do servidor (`clearAllData` em
 * lib/data/actions.ts). A série nova de um treino antigo fica, sem o treino.
 */
export const clearOlder = (data: AppData, cutoff: number, before: Schedule): AppData => {
  const workouts = data.workouts.filter((w) => w.createdAt > cutoff);
  const sessions = data.sessions.filter((s) => s.startedAt > cutoff);
  const sessionIds = new Set(sessions.map((s) => s.id));
  return {
    ...revokeOlder(data, cutoff),
    workouts,
    sessions,
    sets: data.sets
      .filter((s) => s.createdAt > cutoff)
      .map((s) => (s.sessionId && !sessionIds.has(s.sessionId) ? { ...s, sessionId: undefined } : s)),
    schedule: clearSchedule(before, data.schedule, workouts.map((w) => w.id)),
  };
};
