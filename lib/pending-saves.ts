import { clearOlder, revokeOlder } from "@/lib/clear-request";
import type { SeenSession } from "@/lib/merge";
import type { AppData } from "@/lib/schema";
import { removeWorkoutFromSchedule } from "@/lib/schedule";
import type { CardioProfile, CardioSession, Schedule, Workout, WorkoutSession, WorkoutSet } from "@/types";

/**
 * Uma mudança ainda não salva, do jeito que vai ao servidor: o nome da ação e os
 * argumentos (com a versão de antes, quando é uma edição). Cabe em JSON, para a fila
 * sobreviver a recarregar a página ou fechar a aba sem sinal na academia.
 */
export type PendingOp =
  | { method: "saveSet"; args: [WorkoutSet] | [WorkoutSet, WorkoutSet] }
  | { method: "deleteSet"; args: [string] }
  | { method: "saveWorkout"; args: [Workout] | [Workout, Workout] }
  | { method: "deleteWorkout"; args: [string] }
  /** O término leva também os ids das séries da sessão (sem eles nas filas das versões antigas). */
  | {
      method: "saveSession";
      args: [WorkoutSession] | [WorkoutSession, WorkoutSession] | [WorkoutSession, WorkoutSession, string[]];
    }
  /** Com a sessão como a tela a via (sem ela nas filas das versões antigas). */
  | { method: "deleteSession"; args: [string] | [string, SeenSession] }
  | { method: "saveCardioSession"; args: [CardioSession] }
  | { method: "deleteCardioSession"; args: [string] }
  | { method: "saveSchedule"; args: [Schedule, Schedule] }
  | { method: "saveCardioProfile"; args: [CardioProfile] | [CardioProfile, CardioProfile | undefined] }
  | { method: "saveRestSeconds"; args: [number] }
  | { method: "giveHealthConsent"; args: [number] }
  /** Quando foi pedido (vazio nas filas das versões antigas: apaga tudo). */
  | { method: "revokeHealthConsent"; args: [] | [number] }
  /** Quando foi pedido e a agenda daquela hora (vazio nas filas das versões antigas: apaga tudo). */
  | { method: "clearAllData"; args: [] | [number, Schedule] };

/** O que fica guardado no navegador: as mudanças e a conta dona delas. */
export type StoredPending = { owner: string; ops: PendingOp[] };

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);
const hasId = (v: unknown) => isRecord(v) && typeof v.id === "string";
const isSchedule = (v: unknown) => isRecord(v) && Array.isArray(v.days) && Array.isArray(v.rules);
const isId = (v: unknown) => typeof v === "string" && v.length > 0;

/** Confere só o que a tela usa para mostrar a mudança; o servidor valida tudo de novo. */
const VALID: Record<PendingOp["method"], (args: unknown[]) => boolean> = {
  saveSet: (a) => hasId(a[0]),
  deleteSet: (a) => isId(a[0]),
  saveWorkout: (a) => hasId(a[0]),
  deleteWorkout: (a) => isId(a[0]),
  saveSession: (a) => hasId(a[0]) && (a[2] == null || Array.isArray(a[2])),
  deleteSession: (a) => isId(a[0]),
  saveCardioSession: (a) => hasId(a[0]),
  deleteCardioSession: (a) => isId(a[0]),
  saveSchedule: (a) => isSchedule(a[0]),
  saveCardioProfile: (a) => isRecord(a[0]),
  saveRestSeconds: (a) => typeof a[0] === "number" && Number.isFinite(a[0]),
  giveHealthConsent: (a) => typeof a[0] === "number" && Number.isFinite(a[0]),
  revokeHealthConsent: (a) => a.length === 0 || Number.isFinite(a[0]),
  clearAllData: (a) => a.length === 0 || (Number.isFinite(a[0]) && isSchedule(a[1])),
};

/**
 * As mudanças guardadas desta conta, ou nenhuma: de outra conta, com formato
 * desconhecido ou com qualquer item estragado, nada é reaplicado (tudo ou nada,
 * para não mandar só parte de uma sequência).
 */
export const readPending = (stored: unknown, owner: string): PendingOp[] => {
  if (!isRecord(stored) || stored.owner !== owner || !Array.isArray(stored.ops)) return [];
  const ops: PendingOp[] = [];
  for (const op of stored.ops) {
    if (!isRecord(op) || typeof op.method !== "string" || !(op.method in VALID) || !Array.isArray(op.args)) return [];
    if (!VALID[op.method as PendingOp["method"]](op.args)) return [];
    ops.push(op as PendingOp);
  }
  return ops;
};

const upsert = <T extends { id: string }>(list: T[], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list];

/** Devolve à sessão as séries dela que ficaram sem sessão, como faz o servidor (`saveSession`). */
const linkSets = (sets: WorkoutSet[], sessionId: string, ids: string[]): WorkoutSet[] => {
  const own = new Set(ids);
  return sets.map((s) => (!s.sessionId && own.has(s.id) ? { ...s, sessionId } : s));
};

/** Os dados do servidor com as mudanças ainda não salvas por cima, na ordem em que aconteceram. */
export const applyPending = (data: AppData, ops: PendingOp[]): AppData =>
  ops.reduce<AppData>((d, op) => {
    switch (op.method) {
      case "saveSet":
        return { ...d, sets: upsert(d.sets, op.args[0]) };
      case "deleteSet":
        return { ...d, sets: d.sets.filter((s) => s.id !== op.args[0]) };
      case "saveWorkout":
        return { ...d, workouts: upsert(d.workouts, op.args[0]) };
      case "deleteWorkout":
        return {
          ...d,
          workouts: d.workouts.filter((w) => w.id !== op.args[0]),
          schedule: removeWorkoutFromSchedule(d.schedule, op.args[0]),
        };
      case "saveSession":
        return {
          ...d,
          sessions: upsert(d.sessions, op.args[0]),
          sets: linkSets(d.sets, op.args[0].id, op.args[2] ?? []),
        };
      case "deleteSession":
        return {
          ...d,
          sessions: d.sessions.filter((s) => s.id !== op.args[0]),
          sets: d.sets.filter((s) => s.sessionId !== op.args[0]),
        };
      case "saveCardioSession":
        return { ...d, cardioSessions: upsert(d.cardioSessions, op.args[0]) };
      case "deleteCardioSession":
        return { ...d, cardioSessions: d.cardioSessions.filter((s) => s.id !== op.args[0]) };
      case "saveSchedule":
        return { ...d, schedule: op.args[0] };
      case "saveCardioProfile":
        return { ...d, cardioProfile: op.args[0] };
      case "saveRestSeconds":
        return { ...d, restSeconds: op.args[0] };
      case "giveHealthConsent":
        return { ...d, healthConsentAt: d.healthConsentAt ?? op.args[0] };
      case "revokeHealthConsent":
        return revokeOlder(d, op.args[0] ?? Infinity);
      case "clearAllData":
        return clearOlder(d, op.args[0] ?? Infinity, op.args[1] ?? d.schedule);
    }
  }, data);

const isFinish = (op: PendingOp, id: string) =>
  op.method === "saveSession" &&
  op.args[0].id === id &&
  op.args[0].finishedAt !== null &&
  op.args[1]?.finishedAt === null;

/**
 * As sessões recusadas ao começar (já havia outra em andamento) que terminaram antes de a
 * recusa chegar: um treino feito inteiro sem sinal. Quem decide é o término, ainda na fila,
 * que cria a sessão já terminada (lib/merge.ts); até lá, a recusa não vale.
 */
export const createRefusedSessions = () => {
  const waiting = new Set<string>();
  return {
    /** Se a recusa desta mudança espera o término da sessão. `queued` é a fila, com ela na frente. */
    waitsForEnd(op: PendingOp, queued: PendingOp[]): boolean {
      if (op.method !== "saveSession") return false;
      const [{ id }, before] = op.args;
      if (before && !waiting.has(id)) return false;
      if (!queued.slice(1).some((later) => isFinish(later, id))) return false;
      waiting.add(id);
      return true;
    },
    /** Se a sessão desta mudança, já respondida, nunca chegou a ser salva. */
    neverSaved(op: PendingOp): boolean {
      if (op.method !== "saveSession") return false;
      const [{ id }, before] = op.args;
      const refused = waiting.has(id);
      if (isFinish(op, id)) waiting.delete(id);
      return !before || refused;
    },
  };
};
