import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Equipment } from "@/types";
import { LogForm } from "@/components/log-form";

const Harness = ({ onSave }: { onSave: (load: number, reps: number) => void }) => {
  const [equipment, setEquipment] = useState<Equipment>("barbell");
  return (
    <LogForm
      equipments={["barbell", "dumbbell", "machine"]}
      equipment={equipment}
      onEquipmentChange={setEquipment}
      onSave={onSave}
    />
  );
};

describe("LogForm", () => {
  it("pede kg para barra e placas para máquina", async () => {
    const user = userEvent.setup();
    render(<Harness onSave={() => {}} />);
    expect(screen.getByText("Peso (kg)")).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Máquina" }));
    expect(screen.getByText("Placas")).toBeInTheDocument();
    expect(screen.queryByText("Peso (kg)")).not.toBeInTheDocument();
  });

  it("não mostra o seletor quando há um único equipamento", () => {
    render(
      <LogForm
        equipments={["machine"]}
        equipment="machine"
        onEquipmentChange={() => {}}
        onSave={() => {}}
      />,
    );
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });

  it("só salva com carga e repetições válidas", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<Harness onSave={onSave} />);
    const save = screen.getByRole("button", { name: /salvar/i });
    expect(save).toBeDisabled();
    await user.type(screen.getByLabelText("Peso (kg)"), "40");
    await user.type(screen.getByLabelText("Repetições"), "8");
    await user.click(save);
    expect(onSave).toHaveBeenCalledWith(40, 8);
  });

  it("avisa e não salva carga ou repetições acima do teto", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<Harness onSave={onSave} />);
    await user.type(screen.getByLabelText("Peso (kg)"), "40");
    await user.type(screen.getByLabelText("Repetições"), "99999999");
    expect(screen.getByLabelText("Repetições")).toHaveValue(99999);
    expect(screen.getByRole("alert")).toHaveTextContent("Use no máximo 2000 kg e 1000 repetições.");
    expect(screen.getByRole("button", { name: /salvar/i })).toBeDisabled();
  });

  it("no tempo, registra 45 segundos sem conta e avisa o teto em minutos", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<LogForm equipments={["time"]} equipment="time" onEquipmentChange={() => {}} onSave={onSave} />);
    await user.type(screen.getByLabelText("Segundos"), "45");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(onSave).toHaveBeenCalledWith(0.75, 1);
    await user.type(screen.getByLabelText("Minutos"), "180");
    expect(screen.getByRole("alert")).toHaveTextContent("Use no máximo 180 min.");
    expect(screen.getByRole("button", { name: /salv/i })).toBeDisabled();
  });

  it("anuncia a série salva numa região de status que já existia", async () => {
    const user = userEvent.setup();
    render(<Harness onSave={() => {}} />);
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();
    await user.type(screen.getByLabelText("Peso (kg)"), "40");
    await user.type(screen.getByLabelText("Repetições"), "8");
    await user.click(screen.getByRole("button", { name: /salvar/i }));
    expect(status).toHaveTextContent("Série salva.");
  });

  it("um segundo toque logo depois não grava a mesma série de novo", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<Harness onSave={onSave} />);
    await user.type(screen.getByLabelText("Peso (kg)"), "40");
    await user.type(screen.getByLabelText("Repetições"), "8");
    const save = screen.getByRole("button", { name: "Salvar" });
    await user.dblClick(save);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(save).toHaveFocus();
    expect(save).toHaveAttribute("aria-disabled", "true");

    // passado o retorno, a mesma série pode ser feita de novo
    await waitFor(() => expect(save).toHaveTextContent("Salvar"), { timeout: 2500 });
    await user.click(save);
    expect(onSave).toHaveBeenCalledTimes(2);

    // e outra carga vale na hora, sem esperar
    await user.click(screen.getByRole("button", { name: "Aumentar Peso (kg)" }));
    await user.click(save);
    expect(onSave).toHaveBeenCalledTimes(3);
  });

  it("o equipamento é um radiogroup: um Tab só e setas para trocar", async () => {
    const user = userEvent.setup();
    render(<Harness onSave={() => {}} />);
    const barbell = screen.getByRole("radio", { name: "Barra" });
    expect(barbell).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("radio", { name: "Halter" })).toHaveAttribute("tabindex", "-1");
    barbell.focus();
    await user.keyboard("{ArrowRight}");
    const dumbbell = screen.getByRole("radio", { name: "Halter" });
    expect(dumbbell).toHaveAttribute("aria-checked", "true");
    expect(dumbbell).toHaveFocus();
    await user.keyboard("{End}");
    expect(screen.getByRole("radio", { name: "Máquina" })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Barra" })).toHaveAttribute("aria-checked", "true");
  });
});
