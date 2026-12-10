import { useState } from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { radioOption } from "@/lib/radio-group";

const VALUES = ["a", "b", "c"] as const;

const Group = ({ initial }: { initial: (typeof VALUES)[number] | null }) => {
  const [value, setValue] = useState(initial);
  const option = radioOption(VALUES, value, setValue);
  return (
    <div role="radiogroup" aria-label="Opções">
      {VALUES.map((v, i) => (
        <button key={v} role="radio" aria-checked={v === value} onClick={() => setValue(v)} {...option(i)}>
          {v}
        </button>
      ))}
    </div>
  );
};

describe("radioOption", () => {
  it("só a opção escolhida entra no Tab; sem escolha, a primeira", () => {
    const { unmount } = render(<Group initial="b" />);
    expect(screen.getAllByRole("radio").map((r) => r.tabIndex)).toEqual([-1, 0, -1]);
    unmount();
    render(<Group initial={null} />);
    expect(screen.getAllByRole("radio").map((r) => r.tabIndex)).toEqual([0, -1, -1]);
  });

  it("as setas escolhem a vizinha (dando a volta) e levam o foco; Home e End vão às pontas", async () => {
    const user = userEvent.setup();
    render(<Group initial="a" />);
    screen.getByRole("radio", { name: "a" }).focus();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("radio", { name: "c" })).toHaveFocus();
    expect(screen.getByRole("radio", { name: "c" })).toHaveAttribute("aria-checked", "true");
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("radio", { name: "a" })).toHaveFocus();
    await user.keyboard("{End}");
    expect(screen.getByRole("radio", { name: "c" })).toHaveFocus();
    await user.keyboard("{Home}");
    expect(screen.getByRole("radio", { name: "a" })).toHaveAttribute("aria-checked", "true");
  });
});
