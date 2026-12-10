import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { WorkoutSet } from "@/types";
import { getExercise } from "@/lib/exercises";
import { SessionExerciseCard } from "@/components/session-exercise-card";

const exercise = getExercise("ex-supino-reto")!;

const set = (id: string, load: number, reps: number, sessionId = "atual"): WorkoutSet => ({
  id,
  exerciseId: exercise.id,
  sessionId,
  equipment: "barbell",
  loadType: "weight",
  load,
  reps,
  createdAt: 1,
});

/** O cartão com as séries em estado, para remover de verdade. */
const Harness = ({ initial, focusTitle = false }: { initial: WorkoutSet[]; focusTitle?: boolean }) => {
  const [sets, setSets] = useState(initial);
  return (
    <SessionExerciseCard
      exercise={exercise}
      position={1}
      total={3}
      sets={sets}
      history={[...sets].reverse()}
      previous={[set("p1", 55, 10, "antes")]}
      onAddSet={() => false}
      onUpdateSet={vi.fn()}
      onRemoveSet={(id) => setSets((prev) => prev.filter((s) => s.id !== id))}
      focusTitle={focusTitle}
    />
  );
};

describe("SessionExerciseCard", () => {
  it("as séries são uma tabela com cabeçalhos e a sessão anterior", () => {
    render(<Harness initial={[set("s1", 60, 10)]} />);
    const table = screen.getByRole("table", { name: /Séries de Supino reto/ });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "SÉR.",
      "ANTERIOR",
      "KG",
      "REPS",
      "Situação",
    ]);
    const [, done, next] = within(table).getAllByRole("row");
    expect(done).toHaveTextContent("55 kg × 10");
    expect(within(done).getByRole("button", { name: "Editar série 1" })).toHaveTextContent("1");
    expect(done).toHaveTextContent("feita");
    expect(next).toHaveTextContent("sem série anterior");
    expect(next).toHaveTextContent("ainda não feita");
  });

  it("leva o foco ao nome do exercício quando ele é aberto pela lista", () => {
    render(<Harness initial={[]} focusTitle />);
    expect(screen.getByRole("heading", { name: "Supino reto" })).toHaveFocus();
  });

  it("ao remover uma série, o foco vai para a anterior", async () => {
    const user = userEvent.setup();
    render(<Harness initial={[set("s1", 60, 10), set("s2", 62.5, 8)]} />);
    await user.click(screen.getByRole("button", { name: "Editar série 2" }));
    await user.click(screen.getByRole("button", { name: "Remover série" }));
    expect(screen.queryByRole("button", { name: "Editar série 2" })).toBeNull();
    expect(screen.getByRole("button", { name: "Editar série 1" })).toHaveFocus();
  });

  it("ao remover a única série, o foco vai para o campo de carga", async () => {
    const user = userEvent.setup();
    render(<Harness initial={[set("s1", 60, 10)]} />);
    await user.click(screen.getByRole("button", { name: "Editar série 1" }));
    await user.click(screen.getByRole("button", { name: "Remover série" }));
    expect(screen.getByLabelText("Peso (kg)")).toHaveFocus();
  });
});
