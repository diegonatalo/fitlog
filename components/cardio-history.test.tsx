import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StoreContext } from "@/hooks/use-store";
import type { Store } from "@/hooks/use-workout-store";
import type { CardioSession } from "@/types";

vi.mock("@/lib/router", () => ({ Link: () => null }));

import { CardioHistory } from "./cardio-history";

const session = (id: string, hour: number, minutes: number): CardioSession => ({
  id,
  speedKmh: 5.5,
  inclinePct: 2,
  minutes,
  weightKg: 80,
  kcal: 200,
  avgHr: 120,
  createdAt: new Date().setHours(hour, 5, 0, 0),
});

/** O histórico com as sessões em estado, para excluir de verdade. */
const Harness = () => {
  const [cardioSessions, setSessions] = useState([session("c", 18, 20), session("b", 12, 30), session("a", 7, 40)]);
  const removeCardioSession = (id: string) => setSessions((prev) => prev.filter((s) => s.id !== id));
  return (
    <StoreContext value={{ cardioSessions, removeCardioSession } as unknown as Store}>
      <CardioHistory />
    </StoreContext>
  );
};

const user = userEvent.setup();
const button = (name: string) => screen.getByRole("button", { name });
const remove = async (name: string) => {
  await user.click(button(name));
  await user.click(button("Excluir"));
};

describe("excluir do histórico de cardio", () => {
  beforeEach(() => void render(<Harness />));

  it("o botão e o diálogo dizem qual é a sessão", async () => {
    await user.click(button("Excluir sessão: Hoje, 12:05"));
    expect(screen.getByRole("alertdialog")).toHaveAccessibleDescription(/^Hoje, 12:05 · 30 min a 5,5 km\/h\./);
    await user.click(button("Cancelar"));
    expect(button("Excluir sessão: Hoje, 12:05")).toHaveFocus();
  });

  it("o foco vai para a sessão que ficou no lugar e, sem nenhuma, para o título", async () => {
    await remove("Excluir sessão: Hoje, 12:05");
    expect(button("Excluir sessão: Hoje, 07:05")).toHaveFocus();
    await remove("Excluir sessão: Hoje, 07:05");
    expect(button("Excluir sessão: Hoje, 18:05")).toHaveFocus();
    await remove("Excluir sessão: Hoje, 18:05");
    expect(screen.getByRole("heading", { name: "Nenhum cardio salvo" })).toHaveFocus();
  });
});
