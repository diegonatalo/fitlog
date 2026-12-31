import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Store } from "@/hooks/use-workout-store";
import { StoreContext } from "@/hooks/use-store";
import type { CardioProfile } from "@/types";
import { CardioProfileForm } from "./cardio-profile-form";

const CONSENT = "Autorizo o FitLog a guardar meu peso, idade e sexo e as estimativas do cardio";

const setup = (healthConsentAt: number | null, cardioProfile: CardioProfile | null = null) => {
  const store = {
    cardioProfile,
    healthConsentAt,
    saveCardioProfile: vi.fn(),
    giveHealthConsent: vi.fn(),
    revokeHealthConsent: vi.fn(),
  };
  const view = render(
    <StoreContext value={store as unknown as Store}>
      <CardioProfileForm />
    </StoreContext>,
  );
  const rerender = (patch: Partial<typeof store>) =>
    view.rerender(
      <StoreContext value={{ ...store, ...patch } as unknown as Store}>
        <CardioProfileForm />
      </StoreContext>,
    );
  return { store, rerender };
};

describe("CardioProfileForm: consentimento dos dados de saúde", () => {
  it("avisa que são dados de saúde e, sem a caixa marcada, os campos ficam desligados", () => {
    setup(null);
    expect(screen.getByText("dados de saúde")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: CONSENT })).not.toBeChecked();
    expect(screen.getByRole("spinbutton", { name: "Peso (kg)" })).toBeDisabled();
    expect(screen.getByRole("spinbutton", { name: "Idade (anos)" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Masculino" })).toBeDisabled();
  });

  it("marcar a caixa dá a autorização; com ela, o perfil salva", async () => {
    const { store, rerender } = setup(null);
    await userEvent.click(screen.getByRole("checkbox", { name: CONSENT }));
    expect(store.giveHealthConsent).toHaveBeenCalledOnce();

    rerender({ healthConsentAt: Date.UTC(2026, 11, 10, 12) });
    expect(screen.getByRole("checkbox", { name: CONSENT })).toBeChecked();
    expect(screen.getByText(/Autorizado em/)).toBeInTheDocument();
    await userEvent.type(screen.getByRole("spinbutton", { name: "Peso (kg)" }), "70");
    await userEvent.type(screen.getByRole("spinbutton", { name: "Idade (anos)" }), "30");
    await userEvent.click(screen.getByRole("button", { name: "Feminino" }));
    expect(store.saveCardioProfile).toHaveBeenLastCalledWith({ weightKg: 70, age: 30, sex: "female" });
  });

  it("o perfil mudado em outro aparelho aparece, menos no campo que está sendo preenchido", async () => {
    const { store, rerender } = setup(1);
    const saved = { weightKg: 70, age: 30, sex: "female" as const };
    rerender({ cardioProfile: saved });
    const weight = screen.getByRole("spinbutton", { name: "Peso (kg)" });
    const age = screen.getByRole("spinbutton", { name: "Idade (anos)" });
    expect(weight).toHaveValue(70);
    await userEvent.clear(age);
    rerender({ cardioProfile: { ...saved, weightKg: 72, age: 31 } });
    expect(weight).toHaveValue(72);
    expect(age).toHaveValue(null);
    await userEvent.type(age, "40");
    expect(store.saveCardioProfile).toHaveBeenLastCalledWith({ ...saved, weightKg: 72, age: 40 });
  });

  it("não salva a idade de um menor de 18 anos e explica a faixa", async () => {
    const { store } = setup(1);
    await userEvent.type(screen.getByRole("spinbutton", { name: "Peso (kg)" }), "60");
    await userEvent.click(screen.getByRole("button", { name: "Feminino" }));
    await userEvent.type(screen.getByRole("spinbutton", { name: "Idade (anos)" }), "17");
    await userEvent.tab();
    expect(screen.getByText("Use uma idade entre 18 e 100 anos.")).toBeInTheDocument();
    expect(store.saveCardioProfile).not.toHaveBeenCalled();
  });

  it("desmarcar pede confirmação e só então retira a autorização e apaga", async () => {
    const { store } = setup(1, { weightKg: 70, age: 30, sex: "male" });
    await userEvent.click(screen.getByRole("checkbox", { name: CONSENT }));
    expect(screen.getByRole("alertdialog", { name: "Retirar a autorização?" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(store.revokeHealthConsent).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("checkbox", { name: CONSENT }));
    await userEvent.click(screen.getByRole("button", { name: "Retirar e apagar" }));
    expect(store.revokeHealthConsent).toHaveBeenCalledOnce();
    expect(screen.getByRole("spinbutton", { name: "Peso (kg)" })).toHaveValue(null);
  });
});
