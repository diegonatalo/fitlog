import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { WorkoutSet } from "@/types";
import { HistoryList } from "@/components/history-list";

const noop = vi.fn();

/** Uma série de janeiro deste ano, neste dia e nesta hora. */
const setAt = (id: string, day: number, hour: number): WorkoutSet => ({
  id,
  exerciseId: "ex-supino-reto",
  loadType: "weight",
  load: 60,
  reps: 10,
  createdAt: new Date(new Date().getFullYear(), 0, day, hour).getTime(),
});

/** A lista com as séries em estado, para remover de verdade. */
const Harness = ({ initial }: { initial: WorkoutSet[] }) => {
  const [sets, setSets] = useState(initial);
  return <HistoryList sets={sets} onRemoveSet={(id) => setSets((prev) => prev.filter((s) => s.id !== id))} onUpdateSet={noop} />;
};

describe("HistoryList", () => {
  it("names the section by its heading", () => {
    render(<HistoryList sets={[]} onRemoveSet={noop} onUpdateSet={noop} />);
    expect(screen.getByRole("region", { name: "Registros" })).toBeInTheDocument();
  });

  it("diz o ano só nos registros de outro ano", () => {
    const year = new Date().getFullYear();
    const at = (y: number, id: string): WorkoutSet => ({
      id,
      exerciseId: "ex-supino-reto",
      loadType: "weight",
      load: 60,
      reps: 10,
      createdAt: new Date(y, 0, 1, 12).getTime(),
    });
    render(<HistoryList sets={[at(year, "b"), at(year - 1, "a")]} onRemoveSet={noop} onUpdateSet={noop} />);
    expect(screen.getByText(String(year - 1))).toBeInTheDocument();
    expect(screen.queryByText(String(year))).toBeNull();
  });

  it("séries iguais têm nomes diferentes: a data e a posição no dia", () => {
    render(<Harness initial={[setAt("c", 3, 10), setAt("b", 2, 11), setAt("a", 2, 10)]} />);
    const names = screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"));
    expect(new Set(names).size).toBe(3);
    expect(names[1]).toMatch(/^Editar registro: 60 kg × 10, 02 de jan\., série 1/);
  });

  it("ao remover uma série, o foco vai para a que ficou no lugar dela e, sem nenhuma, para o título", async () => {
    const user = userEvent.setup();
    render(<Harness initial={[setAt("c", 3, 10), setAt("b", 2, 11), setAt("a", 2, 10)]} />);
    const remove = async (index: number) => {
      await user.click(screen.getAllByRole("button")[index]);
      await user.click(screen.getByRole("button", { name: "Remover série" }));
    };
    // na tela: a do dia 3 e as duas do dia 2
    await remove(1);
    expect(screen.getAllByRole("button")).toHaveLength(2);
    expect(screen.getByRole("button", { name: /02 de jan/ })).toHaveFocus();
    await remove(1);
    expect(screen.getByRole("button", { name: /03 de jan/ })).toHaveFocus();
    await remove(0);
    expect(screen.getByRole("heading", { name: "Registros" })).toHaveFocus();
  });

  // Com cacheComponents, telas de exercícios diferentes ficam montadas ao mesmo tempo.
  it("uses a different heading id per instance", () => {
    render(
      <>
        <HistoryList sets={[]} onRemoveSet={noop} onUpdateSet={noop} />
        <HistoryList sets={[]} onRemoveSet={noop} onUpdateSet={noop} />
      </>,
    );
    const ids = screen.getAllByRole("heading", { name: "Registros" }).map((h) => h.id);
    expect(ids[0]).toBeTruthy();
    expect(new Set(ids).size).toBe(2);
    for (const region of screen.getAllByRole("region", { name: "Registros" })) {
      expect(ids).toContain(region.getAttribute("aria-labelledby"));
    }
  });
});
