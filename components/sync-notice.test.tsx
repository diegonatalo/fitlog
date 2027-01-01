import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Store } from "@/hooks/use-workout-store";
import { StoreContext } from "@/hooks/use-store";
vi.mock("next/navigation", async (original) => ({
  ...(await original<object>()),
  usePathname: () => "/app/ajustes",
}));

import { SyncNotice } from "./sync-notice";

const IDLE = {
  syncFailure: null,
  syncStuck: false,
  syncConflict: false,
  syncExpired: false,
  syncFull: false,
  syncInvalid: false,
  sessionRefused: false,
  sessionKept: false,
};

const setup = (state: Partial<typeof IDLE> | Record<string, unknown> = {}) => {
  const store = { ...IDLE, retrySync: vi.fn(), discardStuck: vi.fn(), ...state };
  render(
    <StoreContext value={store as unknown as Store}>
      <SyncNotice />
    </StoreContext>,
  );
  return { store };
};

const button = (name: string) => screen.queryByRole("button", { name });

describe("SyncNotice", () => {
  it("sem nada pendente, não aparece", () => {
    setup();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("sem conexão, diz que as mudanças ficam guardadas e que recarregar não as perde", async () => {
    const { store } = setup({ syncFailure: "network" });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("ficam guardadas neste aparelho");
    expect(alert).toHaveTextContent("recarregar a página não as perde");
    expect(alert).not.toHaveTextContent("descarta");
    await userEvent.click(button("Tentar de novo")!);
    expect(store.retrySync).toHaveBeenCalled();
    expect(button("Recarregar")).not.toBeNull();
    expect(button("Descartar a mudança")).toBeNull();
  });

  it("fora da conta, pede para entrar de novo e não oferece recarregar", () => {
    setup({ syncFailure: "signed-out", syncConflict: true });
    expect(screen.getByRole("alert")).toHaveTextContent("entrar de novo com a sua conta");
    expect(button("Tentar de novo")).not.toBeNull();
    expect(button("Recarregar")).toBeNull();
    expect(screen.getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/entrar?de=%2Fapp%2Fajustes");
  });

  it("salvamentos demais: avisa que vão sozinhos em instantes", () => {
    setup({ syncFailure: "limited" });
    expect(screen.getByRole("alert")).toHaveTextContent("Muitas mudanças em pouco tempo");
  });

  it("uma mudança travada pode ser descartada, com confirmação", async () => {
    const { store } = setup({ syncFailure: "network", syncStuck: true });
    await userEvent.click(button("Descartar a mudança")!);
    expect(screen.getByRole("alertdialog", { name: "Descartar a mudança?" })).toBeInTheDocument();
    await userEvent.click(button("Cancelar")!);
    expect(store.discardStuck).not.toHaveBeenCalled();

    await userEvent.click(button("Descartar a mudança")!);
    await userEvent.click(button("Descartar")!);
    expect(store.discardStuck).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("descartada a mudança, o foco vai para o botão do aviso que fica", async () => {
    const Harness = () => {
      const [state, setState] = useState<object>({ ...IDLE, syncFailure: "network", syncStuck: true });
      const store = { ...state, retrySync: vi.fn(), discardStuck: () => setState({ ...IDLE, syncInvalid: true }) };
      return (
        <StoreContext value={store as unknown as Store}>
          <SyncNotice />
        </StoreContext>
      );
    };
    render(<Harness />);
    await userEvent.click(button("Descartar a mudança")!);
    await userEvent.click(button("Descartar")!);
    expect(button("Recarregar")).toHaveFocus();
  });

  it.each([
    [{ syncFull: true }, "limite de registros"],
    [{ sessionRefused: true, syncConflict: true }, "treino em andamento em outro aparelho"],
    [{ sessionKept: true, syncConflict: true }, "continua salvo"],
    [{ syncExpired: true }, "mais de 30 dias para chegar ao servidor"],
    [{ syncConflict: true }, "mudou em outro aparelho"],
    [{ syncInvalid: true }, "o servidor a recusou"],
  ])("recusa %o: pede para recarregar, sem tentar de novo", (state, text) => {
    setup({ ...state, syncFailure: "network" });
    expect(screen.getByRole("alert")).toHaveTextContent(text);
    expect(button("Tentar de novo")).toBeNull();
    expect(button("Recarregar")).not.toBeNull();
  });
});
