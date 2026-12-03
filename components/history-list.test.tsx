import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { HistoryList } from "@/components/history-list";

const noop = vi.fn();

describe("HistoryList", () => {
  it("names the section by its heading", () => {
    render(<HistoryList sets={[]} onRemoveSet={noop} onUpdateSet={noop} />);
    expect(screen.getByRole("region", { name: "Registros" })).toBeInTheDocument();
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
