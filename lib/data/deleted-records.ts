import "server-only";
import { waitUntil } from "@vercel/functions";
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import type { db } from "@/lib/db";
import { deletedRecords } from "@/lib/db/schema";
import { DELETED_KEEP_MS } from "@/lib/validation";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
/** O banco ou uma transação aberta: só o `delete` é usado. */
type Executor = Pick<Tx, "delete"> | Pick<typeof db, "delete">;

/**
 * Apaga as marcas de registros apagados mais velhas que DELETED_KEEP_MS, de todas as
 * contas: uma conta que não apaga mais nada também perde as dela no prazo. O índice
 * por data deixa isso barato. Roda a cada exclusão e, sem cron nem segredo a mais,
 * também depois de abrir o app (schedulePruneDeletedRecords), para o prazo valer mesmo
 * num período sem exclusões.
 */
export async function pruneDeletedRecords(tx: Executor, now = Date.now()) {
  await tx.delete(deletedRecords).where(lt(deletedRecords.deletedAt, new Date(now - DELETED_KEEP_MS)));
}

/**
 * Teto de marcas por conta. Cada exclusão guarda os ids pedidos, mesmo os que ainda não
 * existem (o "criar" pode estar na fila de outra aba); sem teto, um script apagando ids
 * inventados encheria o banco. Uso normal fica muito abaixo disso em 60 dias.
 */
export const DELETED_PER_ACCOUNT_MAX = 20_000;

/** Passando do teto, apaga as marcas mais velhas da conta (só as que sobram). */
export async function capDeletedRecords(tx: Executor, userId: string, max = DELETED_PER_ACCOUNT_MAX) {
  const extra = sql`(select ${deletedRecords.id} from ${deletedRecords} where ${deletedRecords.userId} = ${userId} order by ${deletedRecords.deletedAt} desc, ${deletedRecords.id} offset ${max})`;
  await tx.delete(deletedRecords).where(and(eq(deletedRecords.userId, userId), inArray(deletedRecords.id, extra)));
}

const PRUNE_EVERY_MS = 60 * 60 * 1000;
let lastPrune = 0;

/**
 * Poda depois da resposta, no máximo uma vez por hora nesta instância. Um erro vai
 * para o log sem dado pessoal e não atrapalha a tela.
 */
export function schedulePruneDeletedRecords(database: Executor, now = Date.now()): void {
  if (now - lastPrune < PRUNE_EVERY_MS) return;
  lastPrune = now;
  waitUntil(
    pruneDeletedRecords(database, now).catch((error: unknown) => {
      console.error("Poda dos registros apagados falhou:", error instanceof Error ? error.name : "erro");
    }),
  );
}

/** Só para os testes: volta o relógio da poda. */
export function resetPruneForTests(): void {
  lastPrune = 0;
}
