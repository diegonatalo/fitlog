// @vitest-environment node
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { deletedRecords } from "@/lib/db/schema";
import { DELETED_KEEP_MS } from "@/lib/validation";

vi.mock("server-only", () => ({}));

import { pruneDeletedRecords } from "./deleted-records";

// O banco de verdade fica com o E2E (e2e/server-answers.spec.ts); aqui, a consulta montada.

describe("pruneDeletedRecords", () => {
  it("apaga as marcas mais velhas que o prazo, de todas as contas", async () => {
    const where = vi.fn<(condition: SQL) => Promise<void>>(async () => {});
    const remove = vi.fn(() => ({ where }));
    const now = Date.UTC(2026, 11, 3);
    await pruneDeletedRecords({ delete: remove } as never, now);

    expect(remove).toHaveBeenCalledWith(deletedRecords);
    const { sql, params } = new PgDialect().sqlToQuery(where.mock.calls[0][0]);
    expect(sql).toBe('"deleted_records"."deleted_at" < $1');
    expect(sql).not.toContain("user_id");
    expect(params).toEqual([new Date(now - DELETED_KEEP_MS).toISOString()]);
  });
});
