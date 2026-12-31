// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.hoisted(() => vi.fn());
const loadAppData = vi.hoisted(() => vi.fn());
vi.mock("@/lib/session", () => ({ getCurrentUser }));
vi.mock("@/lib/data/queries", () => ({ loadAppData }));

import { GET } from "./route";

const ask = (account?: string) =>
  GET(new Request("http://localhost/api/data", { headers: account ? { "x-account-id": account } : {} }));

beforeEach(() => {
  vi.clearAllMocks();
  loadAppData.mockResolvedValue({ sets: [] });
});

describe("GET /api/data", () => {
  it("devolve os dados da própria conta, que não ficam em cache nenhum", async () => {
    getCurrentUser.mockResolvedValue({ id: "ana", name: "Ana", email: "ana@exemplo.com" });
    const response = await ask("ana");
    expect(loadAppData).toHaveBeenCalledExactlyOnceWith("ana");
    expect(await response.json()).toEqual({ account: { name: "Ana", email: "ana@exemplo.com" }, data: { sets: [] } });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it.each([
    ["sem sessão", null, "ana"],
    ["com outra conta logada", { id: "bia" }, "ana"],
    ["sem dizer de qual conta é a tela", { id: "ana" }, undefined],
  ])("%s, responde 401 sem ler nada", async (_, user, account) => {
    getCurrentUser.mockResolvedValue(user);
    const response = await ask(account);
    expect(response.status).toBe(401);
    expect(await response.json()).toBeNull();
    expect(loadAppData).not.toHaveBeenCalled();
  });
});
