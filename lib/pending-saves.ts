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
  | { method: "saveSession"; args: [WorkoutSession] | [WorkoutSession, WorkoutSession] }
  | { method: "deleteSession"; args: [string] }
  | { method: "saveCardioSession"; args: [CardioSession] }
  | { method: "deleteCardioSession"; args: [string] }
  | { method: "saveSchedule"; args: [Schedule, Schedule] }
  | { method: "saveCardioProfile"; args: [CardioProfile] | [CardioProfile, CardioProfile | undefined] }
  | { method: "saveRestSeconds"; args: [number] }
  | { method: "giveHealthConsent"; args: [number] }
  | { method: "revokeHealthConsent"; args: [] }
  | { method: "clearAllData"; args: [] };

/** O que fica guardado no navegador: as mudanças e a conta dona delas. */
export type StoredPending = { owner: string; ops: PendingOp[] };

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);
const hasId = (v: unknown) => isRecord(v) && typeof v.id === "string";
const isId = (v: unknown) => typeof v === "string" && v.length > 0;

/** Confere só o que a tela usa para mostrar a mudança; o servidor valida tudo de novo. */
const VALID: Record<PendingOp["method"], (args: unknown[]) => boolean> = {
  saveSet: (a) => hasId(a[0]),
  deleteSet: (a) => isId(a[0]),
  saveWorkout: (a) => hasId(a[0]),
  deleteWorkout: (a) => isId(a[0]),
  saveSession: (a) => hasId(a[0]),
  deleteSession: (a) => isId(a[0]),
  saveCardioSession: (a) => hasId(a[0]),
  deleteCardioSession: (a) => isId(a[0]),
  saveSchedule: (a) => isRecord(a[0]) && Array.isArray(a[0].days) && Array.isArray(a[0].rules),
  saveCardioProfile: (a) => isRecord(a[0]),
  saveRestSeconds: (a) => typeof a[0] === "number" && Number.isFinite(a[0]),
  giveHealthConsent: (a) => typeof a[0] === "number" && Number.isFinite(a[0]),
  revokeHealthConsent: () => true,
  clearAllData: () => true,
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
        return { ...d, sessions: upsert(d.sessions, op.args[0]) };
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
        return { ...d, healthConsentAt: null, cardioProfile: null, cardioSessions: [] };
      case "clearAllData":
        return {
          ...d,
          sets: [],
          workouts: [],
          sessions: [],
          cardioSessions: [],
          cardioProfile: null,
          healthConsentAt: null,
          schedule: { days: [], rules: [] },
        };
    }
  }, data);
