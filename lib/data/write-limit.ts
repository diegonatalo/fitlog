import "server-only";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/db/schema";
import { WRITE_LIMIT } from "@/lib/schema";

/*
 * Limite de gravações por conta (WRITE_LIMIT), na mesma tabela do limite de tentativas
 * de login (`rate_limit`), para valer em todas as instâncias da Vercel sem serviço novo.
 * O Better Auth só lê as chaves dele (IP e rota); a nossa tem um prefixo próprio.
 *
 * Janela fixa: `last_request` guarda o início da janela, e `count` as gravações nela.
 * Uma consulta só (insert ... on conflict), atômica: duas gravações juntas nunca leem
 * a mesma contagem.
 */

export const writeLimitKey = (userId: string) => `fitlog:writes:${userId}`;

/** Conta uma gravação da conta e diz se ela ainda cabe na janela atual. */
export async function countWrite(userId: string, now = Date.now()): Promise<boolean> {
  const key = writeLimitKey(userId);
  const expired = sql`${rateLimit.lastRequest} <= ${now - WRITE_LIMIT.windowMs}`;
  const [row] = await db
    .insert(rateLimit)
    .values({ id: randomUUID(), key, count: 1, lastRequest: now })
    // `id` aleatório: só a `key` decide o conflito (com `id = key`, duas primeiras
    // gravações simultâneas colidiam também na chave primária e uma falhava)
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimit.count} + 1 end`,
        lastRequest: sql`case when ${expired} then ${now} else ${rateLimit.lastRequest} end`,
      },
    })
    .returning({ count: rateLimit.count });
  return row.count <= WRITE_LIMIT.max;
}

/** Apaga a contagem da conta (ao excluir a conta: a linha não tem chave estrangeira). */
export async function forgetWrites(userId: string) {
  await db.delete(rateLimit).where(eq(rateLimit.key, writeLimitKey(userId)));
}
