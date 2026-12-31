// @vitest-environment node
import { drizzle } from "drizzle-orm/node-postgres";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkoutSession } from "@/types";

// As ações de verdade, com o SQL do Drizzle respondido por um banco de mentira. O caminho
// inteiro, com o Postgres, está em e2e/two-devices.spec.ts.

type Query = { text: string; params: unknown[] };

const fake = vi.hoisted(() => ({
  queries: [] as Query[],
  answer: (() => []) as (query: Query) => unknown[][],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/session", () => ({ getCurrentUser: async () => ({ id: "ana", name: "Ana", email: "ana@exemplo.com" }) }));
vi.mock("@/lib/account-rate-limit", () => ({ consumeRateLimit: async () => true }));
vi.mock("@/lib/db", () => ({
  db: drizzle({
    query: async (query: string | { text: string }, params: unknown[] = []) => {
      const text = typeof query === "string" ? query : query.text;
      const asked = { text, params };
      fake.queries.push(asked);
      return { rows: fake.answer(asked) };
    },
  } as never),
}));

import { deleteSession, saveSession } from "./actions";

const at = (ms: number) => new Date(ms).toISOString();

type Saved = {
  session?: Pick<WorkoutSession, "finishedAt">;
  sets?: string[];
};

/** O que está salvo na conta quando a ação chega. */
const saved = ({ session, sets = [] }: Saved) => {
  fake.answer = ({ text }) => {
    if (text.startsWith('select "finished_at" from "workout_sessions"')) {
      return session ? [[session.finishedAt === null ? null : at(session.finishedAt)]] : [];
    }
    if (text.startsWith('select "id" from "workout_sets"')) return sets.map((id) => [id]);
    return [];
  };
};

const deletes = () =>
  fake.queries
    .map((query) => query.text)
    .filter((text) => /^delete from "workout_(sets|sessions)"/.test(text))
    .map((text) => text.split('"')[1]);

beforeEach(() => {
  fake.queries.length = 0;
  fake.answer = () => [];
});

describe("deleteSession", () => {
  const open = { finished: false, setIds: ["a"] };

  it("apaga a sessão e as séries que a tela mostrava, em andamento ou terminada", async () => {
    saved({ session: { finishedAt: null }, sets: ["a"] });
    expect(await deleteSession("ana", "s1", open)).toBe("saved");
    expect(deletes()).toEqual(["workout_sets", "workout_sessions"]);

    saved({ session: { finishedAt: 50 }, sets: ["a", "b"] });
    expect(await deleteSession("ana", "s1", { finished: true, setIds: ["b", "a"] })).toBe("saved");
  });

  it.each<[string, Saved, unknown]>([
    ["terminada em outro aparelho", { session: { finishedAt: 50 }, sets: ["a"] }, open],
    ["com uma série que a tela não viu", { session: { finishedAt: null }, sets: ["a", "b"] }, open],
    ["reaberta em outro aparelho", { session: { finishedAt: null }, sets: ["a"] }, { ...open, finished: true }],
    ["terminada, num pedido de uma versão antiga", { session: { finishedAt: 50 } }, undefined],
    ["com séries, num pedido de uma versão antiga", { session: { finishedAt: null }, sets: ["a"] }, undefined],
  ])("%s: nada é apagado, e a resposta é conflito", async (_, state, seen) => {
    saved(state);
    expect(await deleteSession("ana", "s1", seen)).toBe("conflict");
    expect(deletes()).toEqual([]);
  });

  it("um pedido antigo ainda descarta um treino vazio", async () => {
    saved({ session: { finishedAt: null } });
    expect(await deleteSession("ana", "s1")).toBe("saved");
    expect(deletes()).toContain("workout_sessions");
  });

  it("repetir um pedido que já apagou responde salvo", async () => {
    expect(await deleteSession("ana", "s1", open)).toBe("saved");
  });

  it("um pedido fora do formato é recusado", async () => {
    saved({ session: { finishedAt: null } });
    expect(await deleteSession("ana", "s1", { finished: "não", setIds: [] })).toBe("invalid");
    expect(await deleteSession("ana", "s1", { finished: false, setIds: ["x".repeat(65)] })).toBe("invalid");
    expect(deletes()).toEqual([]);
  });
});

describe("saveSession: término de uma sessão recusada ao começar", () => {
  const started = Date.now() - 3_600_000;
  const open: WorkoutSession = { id: "s1", workoutId: null, name: "Treino livre", startedAt: started, finishedAt: null };
  const finished = { ...open, finishedAt: started + 1_800_000 };

  /** Outra sessão em andamento na conta, e a deste treino apagada ou nunca salva. */
  const account = ({ deleted = false } = {}) => {
    fake.answer = ({ text }) => {
      if (text.includes('from "deleted_records"')) return deleted ? [["s1"]] : [];
      if (text.startsWith("select count(")) return [["1"]];
      if (text.includes('"finished_at" is null')) return [["outra"]];
      return [];
    };
  };
  const written = () => fake.queries.filter(({ text }) => /^(insert into "workout_sessions"|update "workout_sets")/.test(text));

  it("ela entra terminada, com as séries da conta que ficaram sem sessão", async () => {
    account();
    expect(await saveSession("ana", finished, open, ["a", "b"])).toBe("saved");
    const [session, sets] = written();
    expect(session.text).toContain('insert into "workout_sessions"');
    expect(sets.text).toContain('"session_id" is null');
    expect(sets.params).toEqual(["s1", "ana", "a", "b"]);
  });

  it("de uma versão antiga, sem as séries, entra do mesmo jeito", async () => {
    account();
    expect(await saveSession("ana", finished, open)).toBe("saved");
    expect(written()).toHaveLength(1);
  });

  it("começar outra continua recusado, e uma sessão apagada não volta", async () => {
    account();
    expect(await saveSession("ana", open)).toBe("conflict");
    account({ deleted: true });
    expect(await saveSession("ana", finished, open, ["a"])).toBe("conflict");
    expect(written()).toEqual([]);
  });
});
