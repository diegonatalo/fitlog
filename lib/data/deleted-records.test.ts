// @vitest-environment node
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { deletedRecords } from "@/lib/db/schema";
import { DELETED_KEEP_MS } from "@/lib/validation";

vi.mock("server-only", () => ({}));
const waitUntil = vi.hoisted(() => vi.fn());
vi.mock("@vercel/functions", () => ({ waitUntil }));

import { capDeletedRecords, pruneDeletedRecords, resetPruneForTests, schedulePruneDeletedRecords } from "./deleted-records";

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

describe("capDeletedRecords", () => {
  it("apaga só as marcas da conta que passam do teto, das mais velhas", async () => {
    const where = vi.fn<(condition: SQL) => Promise<void>>(async () => {});
    const remove = vi.fn(() => ({ where }));
    await capDeletedRecords({ delete: remove } as never, "conta-1", 3);

    expect(remove).toHaveBeenCalledWith(deletedRecords);
    const { sql, params } = new PgDialect().sqlToQuery(where.mock.calls[0][0]);
    expect(sql).toContain('"deleted_records"."user_id" = $1');
    expect(sql).toContain('order by "deleted_records"."deleted_at" desc');
    expect(sql).toMatch(/offset \$\d/);
    expect(params).toEqual(["conta-1", "conta-1", 3]);
  });
});

describe("schedulePruneDeletedRecords", () => {
  it("poda depois da resposta, no máximo uma vez por hora", async () => {
    resetPruneForTests();
    waitUntil.mockReset();
    const where = vi.fn(async () => {});
    const database = { delete: vi.fn(() => ({ where })) } as never;
    const now = Date.UTC(2026, 11, 3);

    schedulePruneDeletedRecords(database, now);
    expect(waitUntil).toHaveBeenCalledOnce();
    await waitUntil.mock.calls[0][0];
    expect(where).toHaveBeenCalledOnce();

    schedulePruneDeletedRecords(database, now + 30 * 60 * 1000);
    expect(waitUntil).toHaveBeenCalledOnce();
    schedulePruneDeletedRecords(database, now + 61 * 60 * 1000);
    expect(waitUntil).toHaveBeenCalledTimes(2);
  });

  it("um erro do banco vai para o log sem dado e não derruba a tela", async () => {
    resetPruneForTests();
    waitUntil.mockReset();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const database = { delete: () => ({ where: async () => Promise.reject(new TypeError("valor secreto")) }) } as never;
    schedulePruneDeletedRecords(database);
    await waitUntil.mock.calls[0][0];
    expect(log).toHaveBeenCalledWith(expect.any(String), "TypeError");
    expect(JSON.stringify(log.mock.calls)).not.toContain("valor secreto");
    log.mockRestore();
  });
});
