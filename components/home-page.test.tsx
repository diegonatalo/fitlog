import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { StoreContext } from "@/hooks/use-store";
import type { Store } from "@/hooks/use-workout-store";
import type { WorkoutSession } from "@/types";

vi.mock("@/lib/router", () => ({ Link: () => null, useNavigate: () => vi.fn() }));

import { HomePage } from "./home-page";

// quinta-feira
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 10, 20));
});
afterEach(() => void vi.useRealTimers());

const session = (id: string, day: number, hour: number): WorkoutSession => ({
  id,
  workoutId: null,
  name: "Treino livre",
  startedAt: new Date(2026, 11, day, hour).getTime(),
  finishedAt: new Date(2026, 11, day, hour + 1).getTime(),
});

it("o número da semana conta dias de treino, como o planejado, e o rótulo diz isso", () => {
  // dois treinos na terça e um na quinta, com quatro dias planejados
  const sessions = [session("c", 10, 18), session("b", 8, 18), session("a", 8, 7)];
  const store = {
    workouts: [{ id: "w1", name: "Push", exerciseIds: [], createdAt: 1 }],
    sessions,
    finishedSessions: sessions,
    sets: [],
    setsByExercise: new Map(),
    setsBySession: new Map(),
    activeSession: null,
    schedule: {
      days: [7, 8, 10, 11].map((day) => ({
        date: `2026-12-${String(day).padStart(2, "0")}`,
        plan: { type: "workout", workoutId: "w1" },
      })),
      rules: [],
    },
  };
  render(
    <StoreContext value={store as unknown as Store}>
      <HomePage />
    </StoreContext>,
  );
  const stat = screen.getByText("Dias de treino").parentElement!;
  expect(stat).toHaveTextContent("2/4");
  expect(stat).toHaveTextContent("nesta semana");
});
