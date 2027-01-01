import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { StoreContext } from "@/hooks/use-store";
import type { Store } from "@/hooks/use-workout-store";

vi.mock("@/lib/router", () => ({
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
}));

import { ExercisePicker } from "./exercise-picker";
import { LibraryPage } from "./library-page";

const search = () => screen.getByRole("textbox", { name: "Buscar exercício" });

// a do formulário do treino está em workout-form.test.tsx
describe("busca de exercícios sem acento", () => {
  it("na biblioteca", async () => {
    render(
      <StoreContext value={{ setsByExercise: new Map() } as unknown as Store}>
        <LibraryPage />
      </StoreContext>,
    );
    await userEvent.type(search(), "triceps");
    expect(screen.getAllByRole("link")).toHaveLength(6);
  });

  it("limpar a busca devolve o foco ao campo", async () => {
    render(
      <StoreContext value={{ setsByExercise: new Map() } as unknown as Store}>
        <LibraryPage />
      </StoreContext>,
    );
    await userEvent.type(search(), "triceps");
    await userEvent.click(screen.getByRole("button", { name: "Limpar busca" }));
    expect(search()).toHaveValue("");
    expect(search()).toHaveFocus();
  });

  it("no treino livre", async () => {
    render(<ExercisePicker exclude={[]} onPick={vi.fn()} />);
    await userEvent.type(search(), "triceps");
    expect(screen.getAllByRole("button")).toHaveLength(6);
  });
});
