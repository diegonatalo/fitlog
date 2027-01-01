"use server";

import { and, count, eq, inArray, isNotNull, isNull, lte, notExists, sql } from "drizzle-orm";
import { consumeRateLimit } from "@/lib/account-rate-limit";
import { db } from "@/lib/db";
import {
  cardioSessions,
  deletedRecords,
  userSettings,
  workoutSessions,
  workoutSets,
  workouts,
} from "@/lib/db/schema";
import {
  canDeleteSession,
  mergeProfile,
  mergeSchedule,
  mergeSession,
  mergeSet,
  mergeWorkout,
  type SaveResult,
} from "@/lib/merge";
import { clearCutoff, clearSchedule, keepHealth } from "@/lib/clear-request";
import { clampRest } from "@/lib/rest";
import { removeWorkoutFromSchedule } from "@/lib/schedule";
import {
  idSchema,
  normalizeCardioProfile,
  normalizeCardioSession,
  normalizeClearRequest,
  normalizeEraseRequest,
  normalizeSchedule,
  normalizeSeenSession,
  normalizeSession,
  normalizeSet,
  normalizeSetIds,
  normalizeWorkout,
} from "@/lib/schema";
import { consentTime, hasHealthConsent } from "@/lib/health-consent";
import { atRecordLimit, isStaleCreate, type RecordKind, WRITE_LIMIT, writeLimitKey } from "@/lib/validation";
import { getCurrentUser } from "@/lib/session";
import type { Schedule } from "@/types";
import {
  cardioToRow,
  sessionFromRow,
  sessionToRow,
  setFromRow,
  setToRow,
  workoutFromRow,
  workoutToRow,
} from "./rows";
import { capDeletedRecords, pruneDeletedRecords } from "./deleted-records";

/*
 * Cada ação confere a sessão de novo e valida o que chegou: elas são endpoints
 * públicos, e o navegador pode mandar qualquer coisa. Toda escrita é limitada
 * às linhas da própria pessoa (user_id) e contada no limite de gravações por
 * conta (WRITE_LIMIT).
 *
 * Toda ação responde com um SaveResult em vez de lançar exceção: a fila da tela
 * repete o que falhou por exceção (rede), e uma recusa repetida para sempre
 * travaria todas as mudanças seguintes (lib/merge.ts diz o que cada resposta faz).
 *
 * O primeiro argumento é a conta para a qual a tela foi carregada. Ele não dá
 * acesso a nada: só faz a ação recusar quando outra conta entrou em outra aba,
 * em vez de gravar os dados de uma pessoa na conta da outra.
 *
 * Quem edita manda também como estava antes: só o que mudou é aplicado, e uma
 * tela desatualizada não desfaz o que outro aparelho salvou (lib/merge.ts).
 */

/** Dados recusados: a ação responde "invalid" (final), nunca uma exceção repetida pela fila. */
class InvalidInput extends Error {}

function valid<T>(value: T | null): T {
  if (value === null) throw new InvalidInput("Dados inválidos.");
  return value;
}

function validId(id: unknown): string {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) throw new InvalidInput("Dados inválidos.");
  return parsed.data;
}

/**
 * Confere a conta, conta a gravação e roda a ação. Sem sessão, ou com outra conta neste
 * navegador, a resposta é "signed-out": a mudança espera na fila até a pessoa entrar de
 * novo. Passando do limite de gravações, "limited": ela espera e vai de novo.
 */
async function requireUserWrite(owner: unknown, run: (userId: string) => Promise<SaveResult | void>): Promise<SaveResult> {
  const user = await getCurrentUser();
  if (!user || user.id !== owner) return "signed-out";
  if (!(await consumeRateLimit(writeLimitKey(user.id), WRITE_LIMIT))) return "limited";
  try {
    return (await run(user.id)) ?? "saved";
  } catch (error) {
    if (error instanceof InvalidInput) return "invalid";
    throw error;
  }
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Settings = typeof userSettings.$inferSelect;

/**
 * Trava os ajustes da conta até o fim: os salvamentos de uma conta passam um por
 * vez, e nada muda entre ler o que está salvo e gravar.
 */
function withAccountLock<T>(userId: string, run: (tx: Tx, settings: Settings | undefined) => Promise<T>) {
  return db.transaction(async (tx) => {
    const [settings] = await tx.select().from(userSettings).where(eq(userSettings.userId, userId)).for("update");
    return run(tx, settings);
  });
}

/** As tabelas que crescem com o uso, cada uma com o seu teto por conta (RECORD_LIMITS). */
const RECORD_TABLES = {
  sets: workoutSets,
  sessions: workoutSessions,
  cardioSessions,
  workouts,
} satisfies Record<RecordKind, unknown>;

/**
 * Se a conta já tem o máximo de registros deste tipo. Só se pergunta antes de criar
 * um novo, dentro da trava da conta, então dois salvamentos juntos não passam do teto.
 */
async function isFull(tx: Tx, userId: string, kind: RecordKind) {
  const table = RECORD_TABLES[kind];
  const [{ total }] = await tx.select({ total: count() }).from(table).where(eq(table.userId, userId));
  return atRecordLimit(kind, total);
}

/**
 * Guarda os ids apagados. Um "criar" que chega depois do "apagar" (de uma aba que
 * estava sem sinal, ou da fila de uma aba fechada adotada por outra) é recusado em
 * vez de trazer o registro de volta.
 */
async function bury(tx: Tx, userId: string, ids: string[]) {
  await pruneDeletedRecords(tx);
  if (ids.length === 0) return;
  await tx
    .insert(deletedRecords)
    .values(ids.map((id) => ({ userId, id })))
    .onConflictDoNothing();
  await capDeletedRecords(tx, userId);
}

/**
 * Por que este registro não pode entrar como novo, ou null se pode: "expired" quando foi
 * criado há tanto tempo (STALE_CREATE_MS) que a marca do apagado pode já ter saído, e
 * "conflict" quando o id foi apagado (salvar o traria de volta).
 */
async function createRefusal(
  tx: Tx,
  userId: string,
  id: string,
  createdAt: number,
): Promise<"expired" | "conflict" | null> {
  if (isStaleCreate(createdAt, Date.now())) return "expired";
  const [row] = await tx
    .select({ id: deletedRecords.id })
    .from(deletedRecords)
    .where(and(eq(deletedRecords.userId, userId), eq(deletedRecords.id, id)));
  return row === undefined ? null : "conflict";
}

/** Apaga as linhas da conta com estes ids e guarda os ids apagados, dentro da trava. */
async function deleteRows(tx: Tx, userId: string, table: (typeof RECORD_TABLES)[RecordKind], ids: string[]) {
  const gone = await tx
    .delete(table)
    .where(and(eq(table.userId, userId), inArray(table.id, ids)))
    .returning({ id: table.id });
  // o id vai mesmo sem linha: o "criar" pode ainda estar na fila de outra aba
  await bury(tx, userId, [...new Set([...ids, ...gone.map((row) => row.id)])]);
}

/** Como estava antes da edição; ausente para o que é novo. */
function previous<T>(input: unknown, normalize: (value: unknown) => T | null): T | undefined {
  return input === undefined || input === null ? undefined : valid(normalize(input));
}

/* ---------- Sets ---------- */

/** Se a sessão existe na conta (uma série de sessão recusada ou apagada fica sem sessão). */
async function sessionExists(tx: Tx, userId: string, id: string) {
  const [row] = await tx
    .select({ id: workoutSessions.id })
    .from(workoutSessions)
    .where(and(eq(workoutSessions.userId, userId), eq(workoutSessions.id, id)));
  return row !== undefined;
}

export async function saveSet(owner: unknown, input: unknown, before?: unknown): Promise<SaveResult> {
  return requireUserWrite(owner, async (userId) => {
    const next = valid(normalizeSet(input));
    // o "antes" e o que está salvo podem ser séries antigas: só se arrumam, sem recusar
    const base = previous(before, (value) => normalizeSet(value, { strict: false }));
    return withAccountLock(userId, async (tx) => {
      const [saved] = await tx
        .select()
        .from(workoutSets)
        .where(and(eq(workoutSets.userId, userId), eq(workoutSets.id, next.id)));
      const merged = mergeSet(base, next, saved && valid(normalizeSet(setFromRow(saved), { strict: false })));
      if (!merged) return "conflict";
      const refusal = saved ? null : await createRefusal(tx, userId, next.id, next.createdAt);
      if (refusal) return refusal;
      if (!saved && (await isFull(tx, userId, "sets"))) return "full";
      // a sessão foi recusada (outro aparelho já tinha uma aberta) ou apagada: a série
      // fica no histórico do exercício, sem apontar para uma sessão que não existe
      const set =
        merged.sessionId && !(await sessionExists(tx, userId, merged.sessionId))
          ? { ...merged, sessionId: undefined }
          : merged;
      const row = setToRow(userId, set);
      await tx
        .insert(workoutSets)
        .values(row)
        .onConflictDoUpdate({ target: [workoutSets.userId, workoutSets.id], set: row });
      return "saved";
    });
  });
}

export async function deleteSet(owner: unknown, id: unknown): Promise<SaveResult> {
  return requireUserWrite(owner, async (userId) => {
    const setId = validId(id);
    await withAccountLock(userId, (tx) => deleteRows(tx, userId, workoutSets, [setId]));
  });
}

/* ---------- Workouts ---------- */

export async function saveWorkout(owner: unknown, input: unknown, before?: unknown): Promise<SaveResult> {
  return requireUserWrite(owner, async (userId) => {
    const next = valid(normalizeWorkout(input));
    const base = previous(before, normalizeWorkout);
    return withAccountLock(userId, async (tx) => {
      const [saved] = await tx
        .select()
        .from(workouts)
        .where(and(eq(workouts.userId, userId), eq(workouts.id, next.id)));
      const merged = mergeWorkout(base, next, saved && valid(normalizeWorkout(workoutFromRow(saved))));
      if (!merged) return "conflict";
      const refusal = saved ? null : await createRefusal(tx, userId, next.id, next.createdAt);
      if (refusal) return refusal;
      if (!saved && (await isFull(tx, userId, "workouts"))) return "full";
      const row = workoutToRow(userId, merged);
      await tx
        .insert(workouts)
        .values(row)
        .onConflictDoUpdate({ target: [workouts.userId, workouts.id], set: row });
      return "saved";
    });
  });
}

/** Apaga o treino e tira da agenda salva, que pode ser mais nova que a da tela. */
export async function deleteWorkout(owner: unknown, id: unknown): Promise<SaveResult> {
  return requireUserWrite(owner, async (userId) => {
    const workoutId = validId(id);
    await withAccountLock(userId, async (tx, settings) => {
      await deleteRows(tx, userId, workouts, [workoutId]);
      if (!settings) return;
      const schedule = removeWorkoutFromSchedule(normalizeSchedule(settings.schedule), workoutId);
      await tx.update(userSettings).set({ schedule }).where(eq(userSettings.userId, userId));
    });
  });
}

/* ---------- Sessions ---------- */

/** Se a conta tem uma sessão em andamento. Uma sessão terminada que vai ser reaberta não conta. */
async function hasActiveSession(tx: Tx, userId: string) {
  const open = await tx
    .select({ id: workoutSessions.id })
    .from(workoutSessions)
    .where(and(eq(workoutSessions.userId, userId), isNull(workoutSessions.finishedAt)))
    .limit(1);
  return open.length > 0;
}

/** `sets` são os ids das séries da sessão, mandados no término. */
export async function saveSession(
  owner: unknown,
  input: unknown,
  before?: unknown,
  sets?: unknown,
): Promise<SaveResult> {
  return requireUserWrite(owner, async (userId) => {
    const next = valid(normalizeSession(input));
    const base = previous(before, normalizeSession);
    const setIds = previous(sets, normalizeSetIds) ?? [];
    return withAccountLock(userId, async (tx) => {
      const [saved] = await tx
        .select()
        .from(workoutSessions)
        .where(and(eq(workoutSessions.userId, userId), eq(workoutSessions.id, next.id)));
      const merged = mergeSession(base, next, saved && valid(normalizeSession(sessionFromRow(saved))));
      if (!merged) return "conflict";
      if (!saved) {
        const refusal = await createRefusal(tx, userId, next.id, next.startedAt);
        if (refusal) return refusal;
        // uma sessão em andamento por conta: o outro aparelho já começou uma, e esta não
        // vale (a tela tira a sessão recusada, e as séries dela ficam sem sessão)
        if (merged.finishedAt === null && (await hasActiveSession(tx, userId))) return "conflict";
        if (await isFull(tx, userId, "sessions")) return "full";
      }
      // reabrir também respeita uma sessão em andamento por conta (a tela volta a mostrá-la terminada)
      const reopening = saved && saved.finishedAt !== null && merged.finishedAt === null;
      if (reopening && (await hasActiveSession(tx, userId))) return "conflict";
      const row = sessionToRow(userId, merged);
      await tx
        .insert(workoutSessions)
        .values(row)
        .onConflictDoUpdate({ target: [workoutSessions.userId, workoutSessions.id], set: row });
      // recusada ao começar, a sessão só entra agora, terminada: as séries dela, salvas sem
      // sessão, voltam para ela
      if (!saved && setIds.length > 0) {
        await tx
          .update(workoutSets)
          .set({ sessionId: next.id })
          .where(and(eq(workoutSets.userId, userId), inArray(workoutSets.id, setIds), isNull(workoutSets.sessionId)));
      }
      return "saved";
    });
  });
}

/**
 * Apaga a sessão e as séries feitas nela. `input` é como a tela a via: se ela mudou em outro
 * aparelho (terminou ou ganhou séries), nada é apagado e a resposta é "conflict".
 */
export async function deleteSession(owner: unknown, id: unknown, input?: unknown): Promise<SaveResult> {
  return requireUserWrite(owner, async (userId) => {
    const sessionId = validId(id);
    const seen = previous(input, normalizeSeenSession);
    return withAccountLock(userId, async (tx) => {
      const [saved] = await tx
        .select({ finishedAt: workoutSessions.finishedAt })
        .from(workoutSessions)
        .where(and(eq(workoutSessions.userId, userId), eq(workoutSessions.id, sessionId)));
      if (saved) {
        const current = await tx
          .select({ id: workoutSets.id })
          .from(workoutSets)
          .where(and(eq(workoutSets.userId, userId), eq(workoutSets.sessionId, sessionId)));
        const now = { finished: saved.finishedAt !== null, setIds: current.map((set) => set.id) };
        if (!canDeleteSession(seen, now)) return "conflict";
      }
      const sets = await tx
        .delete(workoutSets)
        .where(and(eq(workoutSets.userId, userId), eq(workoutSets.sessionId, sessionId)))
        .returning({ id: workoutSets.id });
      await bury(tx, userId, sets.map((set) => set.id));
      await deleteRows(tx, userId, workoutSessions, [sessionId]);
      return "saved";
    });
  });
}

/* ---------- Cardio ---------- */

export async function saveCardioSession(owner: unknown, input: unknown): Promise<SaveResult> {
  return requireUserWrite(owner, async (userId) => {
    const row = cardioToRow(userId, valid(normalizeCardioSession(input)));
    return withAccountLock(userId, async (tx, settings) => {
      // peso, calorias e FC estimadas são dados de saúde: sem a autorização, nada se grava
      if (!hasHealthConsent(settings)) return "invalid";
      const [saved] = await tx
        .select({ id: cardioSessions.id })
        .from(cardioSessions)
        .where(and(eq(cardioSessions.userId, userId), eq(cardioSessions.id, row.id)));
      const refusal = saved ? null : await createRefusal(tx, userId, row.id, row.createdAt.getTime());
      if (refusal) return refusal;
      if (!saved && (await isFull(tx, userId, "cardioSessions"))) return "full";
      await tx
        .insert(cardioSessions)
        .values(row)
        .onConflictDoUpdate({ target: [cardioSessions.userId, cardioSessions.id], set: row });
      return "saved";
    });
  });
}

export async function deleteCardioSession(owner: unknown, id: unknown): Promise<SaveResult> {
  return requireUserWrite(owner, async (userId) => {
    const sessionId = validId(id);
    await withAccountLock(userId, (tx) => deleteRows(tx, userId, cardioSessions, [sessionId]));
  });
}

/* ---------- Preferences ---------- */

export async function saveSchedule(owner: unknown, input: unknown, before?: unknown): Promise<SaveResult> {
  return requireUserWrite(owner, async (userId) => {
    // sem o "antes" (aba de uma versão antiga), não dá para saber o que mudou
    if (before === undefined) return "conflict";
    const [base, next] = [normalizeSchedule(before), normalizeSchedule(input)];
    return withAccountLock(userId, async (tx, settings) => {
      const schedule = settings && mergeSchedule(base, next, normalizeSchedule(settings.schedule));
      if (!schedule) return "conflict";
      await tx
        .update(userSettings)
        .set({ schedule: normalizeSchedule(schedule) })
        .where(eq(userSettings.userId, userId));
      return "saved";
    });
  });
}

export async function saveCardioProfile(owner: unknown, input: unknown, before?: unknown): Promise<SaveResult> {
  return requireUserWrite(owner, async (userId) => {
    const next = valid(normalizeCardioProfile(input));
    const base = previous(before, normalizeCardioProfile);
    return withAccountLock(userId, async (tx, settings) => {
      if (!hasHealthConsent(settings)) return "invalid";
      const cardioProfile = mergeProfile(base, next, normalizeCardioProfile(settings?.cardioProfile) ?? undefined);
      if (!cardioProfile) return "conflict";
      await tx.update(userSettings).set({ cardioProfile }).where(eq(userSettings.userId, userId));
      return "saved";
    });
  });
}

export async function saveRestSeconds(owner: unknown, input: unknown): Promise<SaveResult> {
  return requireUserWrite(owner, async (userId) => {
    if (typeof input !== "number" || !Number.isFinite(input)) throw new InvalidInput("Dados inválidos.");
    await db
      .update(userSettings)
      .set({ restSeconds: clampRest(input) })
      .where(eq(userSettings.userId, userId));
  });
}

/* ---------- Dados de saúde (LGPD, art. 11, I) ---------- */

/**
 * Guarda quando a pessoa autorizou, descontada a espera na fila (`consentTime`); quem já tinha
 * autorizado mantém a primeira data. Sem o `input` (aba de uma versão antiga), vale a hora em
 * que chegou.
 */
export async function giveHealthConsent(owner: unknown, input?: unknown): Promise<SaveResult> {
  return requireUserWrite(owner, async (userId) => {
    const request = input === undefined || input === null ? null : valid(normalizeEraseRequest(input));
    const now = Date.now();
    const healthConsentAt = new Date(request ? consentTime(request, now) : now);
    await withAccountLock(userId, async (tx, settings) => {
      if (hasHealthConsent(settings)) return;
      await tx.update(userSettings).set({ healthConsentAt }).where(eq(userSettings.userId, userId));
    });
  });
}

/** Se a conta tem algum cardio salvo. */
async function hasCardio(tx: Tx, userId: string) {
  const rows = await tx
    .select({ id: cardioSessions.id })
    .from(cardioSessions)
    .where(eq(cardioSessions.userId, userId))
    .limit(1);
  return rows.length > 0;
}

/**
 * Retira a autorização e apaga o perfil do cardio e as sessões de cardio. Um pedido que
 * esperou o sinal apaga só o que existia quando foi feito, como em `clearAllData`; sem o
 * `input` (aba ou fila de uma versão antiga), apaga tudo.
 */
export async function revokeHealthConsent(owner: unknown, input?: unknown): Promise<SaveResult> {
  return requireUserWrite(owner, async (userId) => {
    const request = input === undefined || input === null ? null : valid(normalizeEraseRequest(input));
    const cutoff = request && clearCutoff(request, Date.now());
    await withAccountLock(userId, async (tx, settings) => {
      const gone = await tx
        .delete(cardioSessions)
        .where(
          and(
            eq(cardioSessions.userId, userId),
            cutoff === null ? undefined : lte(cardioSessions.createdAt, new Date(cutoff)),
          ),
        )
        .returning({ id: cardioSessions.id });
      // um cardio antigo ainda na fila de outra aba não volta
      await bury(tx, userId, gone.map((row) => row.id));
      await tx
        .update(userSettings)
        .set(
          settings && cutoff !== null
            ? keepHealth(settings, await hasCardio(tx, userId), cutoff)
            : { cardioProfile: null, healthConsentAt: null },
        )
        .where(eq(userSettings.userId, userId));
    });
  });
}

/* ---------- Bulk ---------- */

/**
 * O que sobra de um "apagar tudo" que esperou o sinal, além dos registros novos: as mesmas
 * regras de `clearOlder` (lib/clear-request.ts), que é como a tela mostra.
 */
async function keepNewSettings(
  tx: Tx,
  userId: string,
  settings: Settings | undefined,
  before: Schedule,
  cutoff: number,
) {
  // a série nova de um treino antigo fica no histórico do exercício
  await tx
    .update(workoutSets)
    .set({ sessionId: null })
    .where(
      and(
        eq(workoutSets.userId, userId),
        isNotNull(workoutSets.sessionId),
        notExists(
          tx
            .select({ id: workoutSessions.id })
            .from(workoutSessions)
            .where(and(eq(workoutSessions.userId, userId), eq(workoutSessions.id, workoutSets.sessionId))),
        ),
      ),
    );
  if (!settings) return;
  const left = await tx.select({ id: workouts.id }).from(workouts).where(eq(workouts.userId, userId));
  await tx
    .update(userSettings)
    .set({
      ...keepHealth(settings, await hasCardio(tx, userId), cutoff),
      schedule: clearSchedule(before, normalizeSchedule(settings.schedule), left.map((w) => w.id)),
    })
    .where(eq(userSettings.userId, userId));
}

/**
 * "Apagar todos os dados": limpa os registros e mantém a conta e o descanso. Um pedido que
 * esperou o sinal apaga só o que existia quando foi feito (lib/clear-request.ts); sem o
 * `input` (aba ou fila de uma versão antiga), não dá para saber quando foi, e apaga tudo.
 */
export async function clearAllData(owner: unknown, input?: unknown): Promise<SaveResult> {
  return requireUserWrite(owner, async (userId) => {
    const request = input === undefined || input === null ? null : valid(normalizeClearRequest(input));
    const cutoff = request && clearCutoff(request, Date.now());
    await withAccountLock(userId, async (tx, settings) => {
      await pruneDeletedRecords(tx);
      for (const [table, createdAt] of [
        [workoutSets, workoutSets.createdAt],
        [workouts, workouts.createdAt],
        [workoutSessions, workoutSessions.startedAt],
        [cardioSessions, cardioSessions.createdAt],
      ] as const) {
        const old = and(eq(table.userId, userId), cutoff === null ? undefined : lte(createdAt, new Date(cutoff)));
        // os ids ficam guardados, para um "criar" antigo na fila não trazer nada de volta
        await tx
          .insert(deletedRecords)
          .select(
            tx
              .select({ userId: table.userId, id: table.id, deletedAt: sql<Date>`now()`.as("deleted_at") })
              .from(table)
              .where(old),
          )
          .onConflictDoNothing();
        await tx.delete(table).where(old);
      }
      if (request && cutoff !== null) {
        await keepNewSettings(tx, userId, settings, request.schedule, cutoff);
        return;
      }
      await tx
        .update(userSettings)
        .set({ cardioProfile: null, healthConsentAt: null, schedule: { days: [], rules: [] } })
        .where(eq(userSettings.userId, userId));
    });
  });
}
