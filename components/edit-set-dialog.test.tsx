import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EditSetDialog } from "@/components/edit-set-dialog";
import type { WorkoutSet } from "@/types";

const plank = (load: number): WorkoutSet => ({
  id: "a",
  exerciseId: "ex-prancha",
  equipment: "time",
  loadType: "time",
  load,
  reps: 1,
  createdAt: 1,
});

const open = (load: number) => {
  const onSave = vi.fn();
  render(<EditSetDialog set={plank(load)} onClose={() => {}} onSave={onSave} />);
  return { onSave, user: userEvent.setup() };
};

describe("EditSetDialog: exercício por tempo", () => {
  it("mostra o tempo salvo em minutos e segundos", async () => {
    const { onSave, user } = open(0.75);
    expect(screen.getByLabelText("Minutos")).toHaveValue(0);
    expect(screen.getByLabelText("Segundos")).toHaveValue(45);
    await user.clear(screen.getByLabelText("Segundos"));
    await user.type(screen.getByLabelText("Segundos"), "30");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(onSave).toHaveBeenCalledWith({ load: 0.5, reps: 1, note: "" });
  });

  it("uma série antiga acima do teto pode ser anotada sem mudar o tempo", async () => {
    const { onSave, user } = open(200);
    expect(screen.queryByRole("alert")).toBeNull();
    await user.type(screen.getByLabelText("Observação (opcional)"), "eram segundos");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(onSave).toHaveBeenCalledWith({ load: 200, reps: 1, note: "eram segundos" });

    await user.clear(screen.getByLabelText("Minutos"));
    await user.type(screen.getByLabelText("Minutos"), "190");
    expect(screen.getByRole("alert")).toHaveTextContent("Use no máximo 180 min.");
  });
});

describe("EditSetDialog: a série mudou em outro aparelho com o diálogo aberto", () => {
  it("salvar leva só o campo mexido, e o resto fica como o outro deixou", async () => {
    const onSave = vi.fn();
    const bench: WorkoutSet = { id: "b", exerciseId: "ex-supino-reto", loadType: "weight", load: 60, reps: 10, createdAt: 1 };
    const { rerender } = render(<EditSetDialog set={bench} onClose={() => {}} onSave={onSave} />);
    rerender(<EditSetDialog set={{ ...bench, load: 65, note: "leve" }} onClose={() => {}} onSave={onSave} />);
    const reps = screen.getByLabelText("Repetições");
    await userEvent.clear(reps);
    await userEvent.type(reps, "8");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(onSave).toHaveBeenCalledWith({ load: 65, reps: 8, note: "leve" });
  });
});
