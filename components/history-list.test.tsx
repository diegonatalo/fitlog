import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { WorkoutSet } from "@/types";
import { HistoryList } from "@/components/history-list";

const noop = vi.fn();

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
