import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SchedulePage } from "@/components/schedule-page";
import { StoreContext } from "@/hooks/use-store";
import { useWorkoutStore, type Persistence } from "@/hooks/use-workout-store";
import { addDays, dateKey, longDayLabel, weekdayOf } from "@/lib/dates";
import { isRepeating, resolvePlan } from "@/lib/schedule";
import type { Schedule } from "@/types";

const today = dateKey(new Date());
const nextWeek = addDays(today, 7);
const saveSchedule = vi.fn<(next: Schedule) => Promise<void>>(async () => {});
const persist = new Proxy({} as Persistence, {
  get: (_, method) => (method === "saveSchedule" ? saveSchedule : async () => {}),
});

/** A agenda da tela, como foi salva por último. */
const schedule = () => saveSchedule.mock.lastCall![0];

const Harness = () => {
  const store = useWorkoutStore(
    {
      sets: [],
      workouts: [],
      sessions: [],
      cardioSessions: [],
      cardioProfile: null,
      healthConsentAt: null,
      schedule: { days: [], rules: [{ id: "r", weekday: weekdayOf(today), from: today, plan: { type: "rest" } }] },
      restSeconds: 90,
    },
    persist,
  );
  return (
    <StoreContext value={store}>
      <SchedulePage />
    </StoreContext>
  );
};

/** Abre o dia de hoje no calendário e desliga o "Repetir". */
const stopRepeating = async () => {
  await act(async () => {
    render(<Harness />);
  });
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: `${longDayLabel(today)}, Descanso` }));
  await user.click(screen.getByRole("switch", { name: /Repetir/ }));
  return user;
};

afterEach(() => vi.clearAllMocks());

describe("SchedulePage: desligar o repetir", () => {
  it("encerra a repetição na hora e mantém o plano só neste dia", async () => {
    const user = await stopRepeating();
    await user.click(screen.getByRole("button", { name: "Salvar dia" }));
    expect(resolvePlan(schedule(), today)).toEqual({ plan: { type: "rest" }, source: "day" });
    expect(isRepeating(schedule(), nextWeek)).toBe(false);
    expect(resolvePlan(schedule(), nextWeek)).toBeNull();
    expect(saveSchedule).toHaveBeenCalledOnce();
  });

  it("com nada planejado, o dia e as próximas semanas ficam livres", async () => {
    const user = await stopRepeating();
    await user.click(screen.getByRole("radio", { name: /Nada planejado/ }));
    await user.click(screen.getByRole("button", { name: "Salvar dia" }));
    expect(resolvePlan(schedule(), today)).toBeNull();
    expect(resolvePlan(schedule(), nextWeek)).toBeNull();
  });
});
