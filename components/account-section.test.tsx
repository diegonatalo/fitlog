import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountContext, StoreContext } from "@/hooks/use-store";
import type { Store } from "@/hooks/use-workout-store";
import { APP_CACHE_NAME, PENDING_SAVES_KEY, WORKOUT_DRAFT_KEY } from "@/lib/storage";

const authClient = vi.hoisted(() => ({
  signOut: vi.fn(),
  revokeOtherSessions: vi.fn(),
  deleteUser: vi.fn(),
  getSession: vi.fn(),
  updateUser: vi.fn(),
}));
vi.mock("@/lib/auth-client", () => ({ authClient }));

import { AccountSection } from "./account-section";

const assign = vi.fn();
const reload = vi.fn();

/** `left`: quantas mudanças continuam sem salvar depois de tentar enviar. */
const setup = (left = 0) => {
  const store = { saving: left > 0, savePending: vi.fn(async () => left), dropPending: vi.fn() };
  render(
    <AccountContext value={{ id: "ana", name: "Ana", email: "ana@exemplo.com" }}>
      <StoreContext value={store as unknown as Store}>
        <AccountSection />
      </StoreContext>
    </AccountContext>,
  );
  return store;
};

beforeEach(() => {
  vi.stubGlobal("location", { origin: "http://localhost:3000", assign, reload });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("AccountSection", () => {
  it("mostra nome e e-mail da conta", () => {
    setup();
    expect(screen.getByText("Ana")).toBeInTheDocument();
    expect(screen.getByText("ana@exemplo.com")).toBeInTheDocument();
  });

  it("mudar nome salva o nome novo da própria conta e recarrega", async () => {
    authClient.getSession.mockResolvedValue({ data: { user: { id: "ana" } } });
    authClient.updateUser.mockResolvedValue({ error: null });
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Mudar nome" }));
    const field = screen.getByRole("textbox", { name: "Nome" });
    expect(screen.getByRole("button", { name: "Salvar nome" })).toBeDisabled();
    await userEvent.clear(field);
    await userEvent.type(field, "  Ana Souza ");
    await userEvent.click(screen.getByRole("button", { name: "Salvar nome" }));
    expect(authClient.updateUser).toHaveBeenCalledWith({ name: "Ana Souza" });
    expect(reload).toHaveBeenCalled();
  });

  it("mudar nome numa aba de outra conta não muda nada", async () => {
    authClient.getSession.mockResolvedValue({ data: { user: { id: "bia" } } });
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Mudar nome" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Nome" }), "x");
    await userEvent.click(screen.getByRole("button", { name: "Salvar nome" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("outra conta");
    expect(authClient.updateUser).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it("sair encerra a sessão e volta para a página inicial", async () => {
    authClient.signOut.mockResolvedValue({ error: null });
    setup();
    sessionStorage.setItem(WORKOUT_DRAFT_KEY, "{}");
    await userEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(authClient.signOut).toHaveBeenCalled();
    expect(sessionStorage.getItem(WORKOUT_DRAFT_KEY)).toBeNull();
    expect(assign).toHaveBeenCalledWith(new URL("http://localhost:3000/"));
  });

  it("com mudanças que não deu para salvar, sair pede confirmação e diz quantas se perdem", async () => {
    authClient.signOut.mockResolvedValue({ error: null });
    const store = setup(3);
    const leave = screen.getByRole("button", { name: "Sair" });
    await userEvent.click(leave);
    const dialog = await screen.findByRole("alertdialog", { name: "Sair sem salvar?" });
    expect(dialog).toHaveTextContent("3 mudanças ainda não foram salvas");
    expect(authClient.signOut).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Continuar na conta" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(leave).toHaveFocus();
    expect(store.dropPending).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();

    await userEvent.click(leave);
    await userEvent.click(await screen.findByRole("button", { name: "Sair e perder" }));
    expect(authClient.signOut).toHaveBeenCalledOnce();
    expect(store.dropPending).toHaveBeenCalledOnce();
    await waitFor(() => expect(assign).toHaveBeenCalled());
  });

  it("sair de todos os aparelhos também espera, e conta o que outra aba da conta guardou", async () => {
    const stored = { owner: "ana", ops: [{ method: "deleteSet", args: ["s1"] }] };
    localStorage.setItem(`${PENDING_SAVES_KEY}:outra-aba`, JSON.stringify(stored));
    authClient.revokeOtherSessions.mockResolvedValue({ error: null });
    authClient.signOut.mockResolvedValue({ error: null });
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Sair de todos os aparelhos" }));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("1 mudança ainda não foi salva");
    expect(authClient.revokeOtherSessions).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Sair e perder" }));
    await waitFor(() => expect(assign).toHaveBeenCalled());
    expect(authClient.revokeOtherSessions).toHaveBeenCalledOnce();
    expect(localStorage.length).toBe(0);
  });

  it("enquanto envia o que falta, avisa que está salvando", async () => {
    authClient.signOut.mockResolvedValue({ error: null });
    const store = setup(1);
    let sent: (left: number) => void = () => {};
    store.savePending.mockReturnValueOnce(new Promise((resolve) => (sent = resolve)));
    await userEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(screen.getByRole("status")).toHaveTextContent("Salvando suas últimas mudanças");
    sent(0);
    await waitFor(() => expect(assign).toHaveBeenCalled());
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("se sair falhar, avisa e fica na tela", async () => {
    authClient.signOut.mockRejectedValue(new Error("offline"));
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível sair.");
    expect(assign).not.toHaveBeenCalled();
  });

  it("sair de todos os aparelhos encerra os outros e depois este", async () => {
    authClient.revokeOtherSessions.mockResolvedValue({ error: null });
    authClient.signOut.mockResolvedValue({ error: null });
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Sair de todos os aparelhos" }));
    expect(authClient.revokeOtherSessions).toHaveBeenCalled();
    expect(authClient.signOut).toHaveBeenCalled();
    expect(assign).toHaveBeenCalledWith(new URL("http://localhost:3000/"));
  });

  it("sair apaga as telas do app guardadas no navegador antes de sair da página", async () => {
    const steps: string[] = [];
    vi.stubGlobal("caches", { delete: async (name: string) => steps.push(name) });
    assign.mockImplementationOnce(() => steps.push("sai da página"));
    authClient.signOut.mockResolvedValue({ error: null });
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Sair" }));
    await waitFor(() => expect(steps).toEqual([APP_CACHE_NAME, "sai da página"]));
  });

  it("se não der para encerrar os outros aparelhos, avisa e continua na conta", async () => {
    authClient.revokeOtherSessions.mockRejectedValue(new Error("offline"));
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Sair de todos os aparelhos" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível sair.");
    expect(authClient.signOut).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });

  it("excluir a conta pede confirmação; cancelar não apaga nada", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Excluir conta" }));
    expect(screen.getByRole("alertdialog", { name: "Excluir sua conta?" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(authClient.deleteUser).not.toHaveBeenCalled();
  });

  const confirmWith = async (password: string) => {
    await userEvent.click(screen.getByRole("button", { name: "Excluir conta" }));
    const dialog = screen.getByRole("alertdialog");
    await userEvent.type(screen.getByLabelText("Sua senha"), password);
    await userEvent.click(dialog.querySelector("button[type=submit]") as HTMLElement);
  };

  it("sem a senha, o botão de excluir fica desabilitado", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Excluir conta" }));
    expect(screen.getByRole("alertdialog").querySelector("button[type=submit]")).toBeDisabled();
  });

  it("confirmar com a senha exclui a conta e sai do app", async () => {
    authClient.deleteUser.mockResolvedValue({ error: null });
    setup();
    await confirmWith("minha-senha-123");
    expect(authClient.deleteUser).toHaveBeenCalledWith({
      password: "minha-senha-123",
      fetchOptions: { headers: { "x-account-id": "ana" } },
    });
    expect(assign).toHaveBeenCalledWith(new URL("http://localhost:3000/"));
  });

  it("senha errada avisa e não sai", async () => {
    authClient.deleteUser.mockResolvedValue({ error: { code: "INVALID_PASSWORD" } });
    setup();
    await confirmWith("errada-123");
    expect(await screen.findByRole("alert")).toHaveTextContent("Senha incorreta");
    expect(assign).not.toHaveBeenCalled();
  });

  it("se outra conta entrou, avisa e não sai", async () => {
    authClient.deleteUser.mockResolvedValue({ error: { code: "ACCOUNT_CHANGED" } });
    setup();
    await confirmWith("minha-senha-123");
    expect(await screen.findByRole("alert")).toHaveTextContent("Outra conta entrou");
    expect(assign).not.toHaveBeenCalled();
  });
});
