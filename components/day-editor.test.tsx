import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ResolvedPlan } from "@/lib/schedule";
import type { Workout } from "@/types";
import { DayEditor } from "./day-editor";

const workouts: Workout[] = [
  { id: "a", name: "Push", exerciseIds: [], createdAt: 1 },
  { id: "b", name: "Pull", exerciseIds: [], createdAt: 1 },
];

const setup = () => {
  const onApply = vi.fn();
  const editor = (workoutId: string | null, repeating: boolean) => (
    <DayEditor
      inline
      date="2026-12-15"
      workouts={workouts}
      current={workoutId ? ({ plan: { type: "workout", workoutId } } as ResolvedPlan) : null}
      repeating={repeating}
      onApply={onApply}
      onClose={() => {}}
    />
  );
  const { rerender } = render(editor(null, false));
  return { onApply, refresh: (workoutId: string, repeating: boolean) => rerender(editor(workoutId, repeating)) };
};

const save = () => userEvent.click(screen.getByRole("button", { name: "Salvar dia" }));

describe("DayEditor: o dia mudou em outro aparelho com o painel aberto", () => {
  it("o painel intocado acompanha, e salvar não desfaz o que o outro planejou", async () => {
    const { onApply, refresh } = setup();
    refresh("a", true);
    expect(screen.getByRole("radio", { name: /Push/ })).toBeChecked();
    await save();
    expect(onApply).toHaveBeenCalledWith({ type: "workout", workoutId: "a" }, true, false);
  });

  it("o que a pessoa já escolheu continua escolhido", async () => {
    const { onApply, refresh } = setup();
    await userEvent.click(screen.getByRole("radio", { name: /Pull/ }));
    refresh("a", false);
    await save();
    expect(onApply).toHaveBeenCalledWith({ type: "workout", workoutId: "b" }, false, false);
  });
});
