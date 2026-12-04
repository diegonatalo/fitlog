import "server-only";
import { lt } from "drizzle-orm";
import type { db } from "@/lib/db";
import { deletedRecords } from "@/lib/db/schema";
import { DELETED_KEEP_MS } from "@/lib/validation";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Apaga as marcas de registros apagados mais velhas que DELETED_KEEP_MS, de todas as
 * contas: uma conta que não apaga mais nada também perde as dela no prazo. O índice
 * por data deixa isso barato, e roda a cada exclusão, sem cron nem segredo a mais.
 */
export async function pruneDeletedRecords(tx: Tx, now = Date.now()) {
  await tx.delete(deletedRecords).where(lt(deletedRecords.deletedAt, new Date(now - DELETED_KEEP_MS)));
}
