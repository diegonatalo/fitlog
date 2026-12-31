import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountData } from "@/lib/account-data";
import type { AppData } from "@/lib/schema";
import type { Store } from "@/hooks/use-workout-store";
import { AccountContext, StoreContext } from "@/hooks/use-store";

vi.mock("@/components/cardio-profile-form", () => ({ CardioProfileForm: () => null }));
vi.mock("@/components/account-section", () => ({ AccountSection: () => null }));

import { SettingsPage } from "./settings-page";

const setup = (state: Partial<Pick<Store, "clearStatus" | "syncFailure">> = {}) => {
  const store = {
    sets: [],
    finishedSessions: [],
    savePending: vi.fn(async () => 0),
    clearAll: vi.fn(),
    clearStatus: null,
    syncFailure: null,
    ...state,
  };
  render(
    <AccountContext value={{ id: "u1", name: "Ana", email: "ana@exemplo.com" }}>
      <StoreContext value={store as unknown as Store}>
        <SettingsPage />
      </StoreContext>
    </AccountContext>,
  );
  return { store };
};

describe("SettingsPage", () => {
  it("não oferece mais exportar nem importar backup", () => {
    setup();
    expect(screen.queryByRole("button", { name: /backup/i })).toBeNull();
    expect(document.querySelector('input[type="file"]')).toBeNull();
  });

  describe("baixar meus dados", () => {
    const EMPTY: AppData = {
      sets: [],
      workouts: [],
      sessions: [],
      cardioSessions: [],
      cardioProfile: null,
      healthConsentAt: null,
      schedule: { days: [], rules: [] },
      restSeconds: 90,
    };
    const set = { id: "s1", exerciseId: "ex-supino-reto", loadType: "weight" as const, load: 40, reps: 10, createdAt: 0 };
    let blob: Blob | undefined;
    const click = vi.fn();

    beforeEach(() => {
      blob = undefined;
      vi.spyOn(URL, "createObjectURL").mockImplementation((b) => {
        blob = b as Blob;
        return "blob:fitlog";
      });
      vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
      vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(click);
    });
    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
      click.mockReset();
    });

    const download = () => userEvent.click(screen.getByRole("button", { name: "Baixar meus dados" }));

    it("envia o que falta e gera um JSON com o que está no servidor, e não com o que está na tela", async () => {
      const { store } = setup();
      const body: AccountData = { account: { name: "Ana Souza", email: "ana@exemplo.com" }, data: { ...EMPTY, sets: [set] } };
      const fetcher = vi.fn(async (...[]: [string, RequestInit]) => {
        expect(store.savePending).toHaveBeenCalledOnce();
        return Response.json(body);
      });
      vi.stubGlobal("fetch", fetcher);
      await download();
      await waitFor(() => expect(click).toHaveBeenCalledOnce());
      expect(fetcher.mock.calls[0][0]).toBe("/api/data");
      expect(fetcher.mock.calls[0][1].headers).toEqual({ "x-account-id": "u1" });
      const json = JSON.parse(await blob!.text());
      expect(json.account).toEqual(body.account);
      expect(json.sets).toHaveLength(1);
      // o id interno da conta não vai para o arquivo
      expect(JSON.stringify(json)).not.toContain("u1");
    });

    it("com mudanças que não deu para salvar, avisa que o arquivo não as tem", async () => {
      const { store } = setup();
      store.savePending.mockResolvedValue(2);
      vi.stubGlobal("fetch", async () => Response.json({ account: { name: "Ana", email: "a@b.c" }, data: EMPTY }));
      await download();
      expect(await screen.findByText(/O arquivo não tem as últimas mudanças/)).toBeInTheDocument();
      expect(click).toHaveBeenCalledOnce();
    });

    it.each([
      ["sem conexão", async () => Promise.reject(new TypeError("offline")), "Verifique sua conexão"],
      ["fora da conta", async () => new Response(null, { status: 401 }), "Entre de novo"],
    ])("%s, avisa e não baixa nada", async (_, fetcher, text) => {
      setup();
      vi.stubGlobal("fetch", fetcher);
      await download();
      expect(await screen.findByRole("alert")).toHaveTextContent(text);
      expect(click).not.toHaveBeenCalled();
    });
  });

  it("apagar tudo pede confirmação, com o foco no Cancelar", async () => {
    const { store } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Apagar todos os dados" }));
    expect(screen.getByRole("alertdialog", { name: "Apagar todos os dados?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancelar" })).toHaveFocus();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(store.clearAll).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Apagar todos os dados" }));
    await userEvent.click(screen.getByRole("button", { name: "Apagar tudo" }));
    expect(store.clearAll).toHaveBeenCalled();
    // quem diz que apagou é o servidor
    expect(screen.queryByText("Dados apagados.")).toBeNull();
  });

  it.each([
    [{ clearStatus: "waiting", syncFailure: null }, "Apagando…"],
    [{ clearStatus: "waiting", syncFailure: "network" }, "Tudo será apagado da sua conta quando a conexão voltar."],
    [{ clearStatus: "waiting", syncFailure: "signed-out" }, "Tudo será apagado da sua conta quando você entrar de novo."],
    [{ clearStatus: "done", syncFailure: null }, "Dados apagados."],
  ] as const)("apagar tudo com %o: diz em que pé está", (state, text) => {
    setup(state);
    expect(screen.getByText(text)).toHaveAttribute("role", "status");
  });

  it("escolhe o tema e pode voltar a seguir o sistema", async () => {
    localStorage.clear();
    setup();
    const group = screen.getByRole("radiogroup", { name: "Tema" });
    expect(screen.getByRole("radio", { name: "Sistema" })).toHaveAttribute("aria-checked", "true");
    await userEvent.click(screen.getByRole("radio", { name: "Escuro" }));
    expect(screen.getByRole("radio", { name: "Escuro" })).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement).toHaveClass("dark");
    await userEvent.click(screen.getByRole("radio", { name: "Sistema" }));
    expect(screen.getByRole("radio", { name: "Sistema" })).toHaveAttribute("aria-checked", "true");
    expect(group).toBeInTheDocument();
  });
});
