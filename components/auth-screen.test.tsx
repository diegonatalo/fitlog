import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP_CACHE_NAME } from "@/lib/storage";

const authClient = vi.hoisted(() => ({
  getSession: vi.fn(),
  signIn: { email: vi.fn() },
  signUp: { email: vi.fn() },
}));
vi.mock("@/lib/auth-client", () => ({ authClient }));

import { AuthScreen } from "./auth-screen";

const steps: string[] = [];
const caches = {
  has: vi.fn(async () => true),
  delete: vi.fn(async (name: string) => {
    steps.push(`apaga ${name}`);
    return true;
  }),
};

beforeEach(() => {
  steps.length = 0;
  vi.stubGlobal("caches", caches);
  vi.stubGlobal("location", { origin: "http://localhost:3000", search: "", assign: () => steps.push("abre o app") });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const signIn = async () => {
  await userEvent.type(screen.getByLabelText("E-mail"), "bia@exemplo.com");
  await userEvent.type(screen.getByLabelText("Senha"), "senha-da-bia");
  await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
};

describe("AuthScreen: as telas do app guardadas no navegador", () => {
  it("entrar apaga as da conta anterior antes de abrir o app", async () => {
    authClient.getSession.mockResolvedValue({ data: { user: { id: "ana" } }, error: null });
    authClient.signIn.email.mockResolvedValue({ error: null });
    render(<AuthScreen mode="sign-in" />);
    await signIn();
    await waitFor(() => expect(steps).toEqual([`apaga ${APP_CACHE_NAME}`, "abre o app"]));
  });

  it("senha errada não apaga nada", async () => {
    authClient.getSession.mockResolvedValue({ data: { user: { id: "ana" } }, error: null });
    authClient.signIn.email.mockResolvedValue({ error: { code: "INVALID_EMAIL_OR_PASSWORD" } });
    render(<AuthScreen mode="sign-in" />);
    await signIn();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(steps).toEqual([]);
  });

  it("chegar sem sessão apaga", async () => {
    authClient.getSession.mockResolvedValue({ data: null, error: null });
    render(<AuthScreen mode="sign-in" />);
    await waitFor(() => expect(steps).toEqual([`apaga ${APP_CACHE_NAME}`]));
  });

  it.each([
    ["sem sinal", () => Promise.reject(new Error("offline"))],
    ["com erro do servidor", () => Promise.resolve({ data: null, error: { status: 500 } })],
    ["com a sessão valendo", () => Promise.resolve({ data: { user: { id: "ana" } }, error: null })],
  ])("chegar %s não apaga", async (_, answer) => {
    authClient.getSession.mockImplementation(answer);
    render(<AuthScreen mode="sign-in" />);
    await waitFor(() => expect(authClient.getSession).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(steps).toEqual([]);
  });
});
