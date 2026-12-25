import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StoreContext } from "@/hooks/use-store";
import type { Store } from "@/hooks/use-workout-store";
import type { CardioSession } from "@/types";

vi.mock("@/lib/router", () => ({ Link: () => null }));

import { CardioChart } from "./cardio-chart";
import { CardioHistory } from "./cardio-history";

const session = (id: string): CardioSession => ({
  id,
  speedKmh: 5.5,
  inclinePct: 2.5,
  minutes: 30,
  weightKg: 80.5,
  kcal: 700,
  avgHr: 120,
  createdAt: Date.now(),
});

describe("números do cardio", () => {
  it("no histórico, vírgula decimal e ponto de milhar no total", () => {
    const store = { cardioSessions: [session("a"), session("b")], removeCardioSession: vi.fn() };
    const { container } = render(
      <StoreContext value={store as unknown as Store}>
        <CardioHistory />
      </StoreContext>,
    );
    expect(screen.getAllByText("30 min · 5,5 km/h · 2,5%")).toHaveLength(2);
    expect(container).toHaveTextContent("60 min · 1.400 kcal");
  });

  it("no gráfico, nem o texto nem a descrição usam ponto decimal", () => {
    const { container } = render(
      <CardioChart input={{ speedKmh: 5.5, inclinePct: 2.5, minutes: 30 }} profile={{ weightKg: 80.5, age: 30, sex: "male" }} />,
    );
    expect(screen.getByRole("img")).toHaveAccessibleName(/a 5,5 km\/h com 2,5% de inclinação/);
    expect(container.textContent).toContain("2,5% (você)");
    expect(container.textContent).not.toMatch(/\d\.\d{1,2}(?!\d)/);
  });
});
