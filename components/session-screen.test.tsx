import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StoreContext } from "@/hooks/use-store";
import { useWorkoutStore, type Persistence } from "@/hooks/use-workout-store";
import type { AppData } from "@/lib/schema";
import type { WorkoutSet } from "@/types";

vi.mock("@/lib/router", () => ({
  useParams: () => ({ id: "s1" }),
  useNavigate: () => vi.fn(),
  Navigate: () => null,
}));

import { SessionScreen } from "@/components/session-screen";

const persist = new Proxy({} as Persistence, { get: () => async () => {} });

const set = (id: string, exerciseId: string, createdAt: number): WorkoutSet => ({
  id,
  exerciseId,
  sessionId: "s1",
  equipment: "barbell",
  loadType: "weight",
  load: 60,
  reps: 10,
  createdAt,
});

const data = (overrides: Partial<AppData> = {}): AppData => ({
  sets: [],
  workouts: [],
  sessions: [{ id: "s1", workoutId: null, name: "Treino livre", startedAt: 1, finishedAt: null }],
  cardioSessions: [],
  cardioProfile: null,
  healthConsentAt: null,
  schedule: { days: [], rules: [] },
  restSeconds: 90,
  ...overrides,
});

const Harness = ({ initial }: { initial: AppData }) => (
  <StoreContext value={useWorkoutStore(initial, persist)}>
    <SessionScreen />
  </StoreContext>
);

const open = async (initial: AppData) => {
  await act(async () => {
    render(<Harness initial={initial} />);
  });
  return userEvent.setup();
};

const heading = (name: string) => screen.getByRole("heading", { level: 2, name });

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe("SessionScreen: treino livre", () => {
  it("escolhe um exercício na biblioteca e registra a série nele", async () => {
    const user = await open(data());
    await user.type(screen.getByRole("textbox", { name: "Buscar exercício" }), "supino reto");
    await user.click(screen.getByRole("button", { name: /Supino reto/ }));
    expect(heading("Supino reto")).toHaveFocus();

    await user.type(screen.getByLabelText("Peso (kg)"), "60");
    await user.type(screen.getByLabelText("Repetições"), "10");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(screen.getByRole("button", { name: "Editar série 1" })).toBeInTheDocument();
  });

  it("depois do primeiro, adiciona outros, sem repetir os que já estão no treino", async () => {
    const user = await open(data({ sets: [set("a", "ex-supino-reto", 2)] }));
    expect(heading("Supino reto")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Adicionar exercício" }));
    const search = screen.getByRole("textbox", { name: "Buscar exercício" });
    expect(search).toHaveFocus();
    await user.type(search, "supino reto");
    expect(screen.getByText("Nenhum exercício encontrado.")).toBeInTheDocument();
    await user.clear(search);
    await user.type(search, "crossover");
    await user.click(screen.getByRole("button", { name: /Crossover/ }));
    expect(heading("Crossover")).toHaveFocus();
    expect(screen.getByRole("region", { name: "Feitos" })).toHaveTextContent("Supino reto");
  });

  it("ao reabrir, continua no último exercício feito", async () => {
    await open(data({ sets: [set("b", "ex-crossover", 3), set("a", "ex-supino-reto", 2)] }));
    expect(heading("Crossover")).toBeInTheDocument();
  });
});

describe("SessionScreen: descanso", () => {
  const timer = () => screen.queryByRole("timer", { name: "Descanso" });

  it("recarregar no meio do descanso continua de onde estava", async () => {
    await open(data({ sets: [set("a", "ex-supino-reto", Date.now() - 30_000)] }));
    expect(timer()).toHaveTextContent(/01:00|00:59/);
  });

  it("o descanso que já acabou não aparece ao abrir", async () => {
    await open(data({ sets: [set("a", "ex-supino-reto", Date.now() - 91_000)] }));
    expect(timer()).toBeNull();
  });

  it("o descanso pulado não volta ao recarregar, e o da próxima série começa", async () => {
    const sets = [set("a", "ex-supino-reto", Date.now() - 30_000)];
    const user = await open(data({ sets }));
    await user.click(screen.getByRole("button", { name: "Pular" }));
    // o botão some: o foco fica na tela, no nome do exercício
    expect(screen.getByRole("heading", { level: 2, name: "Supino reto" })).toHaveFocus();
    expect(timer()).toBeNull();
    cleanup();
    const again = await open(data({ sets }));
    expect(timer()).toBeNull();
    await again.click(screen.getByRole("button", { name: "Salvar" }));
    expect(timer()).toBeInTheDocument();
  });
});

describe("SessionScreen: finalizar", () => {
  const live = () => screen.queryByText(/Ao vivo/);
  const finishButton = () => screen.getAllByRole("button", { name: "Finalizar treino" })[0];

  it("sem nenhuma série, pergunta se quer descartar", async () => {
    const user = await open(data());
    await user.click(finishButton());
    const dialog = screen.getByRole("alertdialog", { name: "Descartar o treino vazio?" });
    await user.click(within(dialog).getByRole("button", { name: "Continuar treino" }));
    expect(live()).toBeInTheDocument();

    await user.click(finishButton());
    await user.click(screen.getByRole("button", { name: "Descartar" }));
    expect(live()).toBeNull();
  });

  it("sem séries, ainda dá para finalizar", async () => {
    const user = await open(data());
    await user.click(finishButton());
    await user.click(screen.getByRole("button", { name: "Finalizar mesmo assim" }));
    expect(live()).toBeNull();
  });

  it("com séries, finaliza direto", async () => {
    const user = await open(data({ sets: [set("a", "ex-supino-reto", 2)] }));
    await user.click(finishButton());
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(live()).toBeNull();
  });
});

describe("SessionScreen: treino montado", () => {
  it("segue a lista do treino, sem a escolha de exercícios", async () => {
    await open(
      data({
        workouts: [{ id: "w1", name: "Push", exerciseIds: ["ex-supino-reto", "ex-crossover"], createdAt: 1 }],
        sessions: [{ id: "s1", workoutId: "w1", name: "Push", startedAt: 1, finishedAt: null }],
      }),
    );
    expect(heading("Supino reto")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Adicionar exercício" })).toBeNull();
  });
});

describe("SessionScreen: treino montado", () => {
  it("o exercício tirado do treino depois de feito continua na tela, com as séries dele", async () => {
    const user = await open(
      data({
        workouts: [{ id: "w1", name: "Push", exerciseIds: ["ex-supino-reto"], createdAt: 1 }],
        sessions: [{ id: "s1", workoutId: "w1", name: "Push", startedAt: 1, finishedAt: null }],
        sets: [set("a", "ex-crucifixo", 2)],
      }),
    );
    expect(heading("Supino reto")).toBeInTheDocument();
    await user.click(within(screen.getByRole("region", { name: "Feitos" })).getByRole("button", { name: /Crucifixo/ }));
    expect(heading("Crucifixo")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar série 1" })).toBeInTheDocument();
  });
});

describe("SessionScreen: dados relidos do servidor", () => {
  it("uma série feita em outro aparelho não troca o exercício aberto", async () => {
    const workout = { id: "w1", name: "Push", exerciseIds: ["ex-supino-reto", "ex-crucifixo"], createdAt: 1 };
    const initial = data({
      workouts: [workout],
      sessions: [{ id: "s1", workoutId: "w1", name: "Push", startedAt: 1, finishedAt: null }],
    });
    const fresh = { ...initial, sets: [set("a", "ex-supino-reto", 2)] };
    const Page = () => {
      const store = useWorkoutStore(initial, persist);
      return (
        <StoreContext value={store}>
          <SessionScreen />
          <button onClick={() => store.replaceData(fresh, store.changeCount())}>Reler</button>
        </StoreContext>
      );
    };
    await act(async () => void render(<Page />));
    await userEvent.type(screen.getByLabelText("Peso (kg)"), "60");
    await userEvent.click(screen.getByRole("button", { name: "Reler" }));
    expect(heading("Supino reto")).toBeInTheDocument();
    expect(screen.getByLabelText("Peso (kg)")).toHaveValue(60);
    expect(screen.getByText("1 série registrada")).toBeInTheDocument();
  });
});
