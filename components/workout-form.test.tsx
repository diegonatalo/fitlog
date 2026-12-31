import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Activity } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Store } from "@/hooks/use-workout-store";
import { AccountContext, StoreContext } from "@/hooks/use-store";
import { WORKOUT_DRAFT_KEY } from "@/lib/storage";
import type { Workout } from "@/types";

const router = vi.hoisted(() => ({
  params: {} as { id?: string },
  navigate: vi.fn(),
}));
vi.mock("@/lib/router", () => ({
  useParams: () => router.params,
  useNavigate: () => router.navigate,
  Navigate: ({ to }: { to: string }) => <p>redirecionado para {to}</p>,
}));

import { WorkoutForm } from "./workout-form";

const push: Workout = { id: "w1", name: "Push", exerciseIds: ["ex-supino-reto", "ex-crucifixo"], createdAt: 1 };
/** O que o formulário mostrou ao abrir o Push. */
const shown = { name: push.name, exerciseIds: push.exerciseIds };

const setup = (workouts: Workout[] = [], account = "ana") => {
  const store = {
    workouts,
    addWorkout: vi.fn((name: string, exerciseIds: string[]) => ({ id: "novo", name, exerciseIds, createdAt: 2 })),
    updateWorkout: vi.fn(),
  };
  // a tela escondida continua montada, como o Next faz ao navegar
  const screenIn = (mode: "visible" | "hidden") => (
    <AccountContext value={{ id: account, name: "Ana", email: "ana@exemplo.com" }}>
      <StoreContext value={store as unknown as Store}>
        <Activity mode={mode}>
          <WorkoutForm />
        </Activity>
      </StoreContext>
    </AccountContext>
  );
  const { rerender } = render(screenIn("visible"));
  /** Os dados relidos do servidor, com a tela aberta. */
  const refresh = (next: Workout[]) => {
    store.workouts = next;
    rerender(screenIn("visible"));
  };
  return { ...store, refresh, show: (mode: "visible" | "hidden") => rerender(screenIn(mode)) };
};

/** Recarregar a página: a tela some sem se despedir, e o sessionStorage da aba continua. */
const reload = (workouts: Workout[] = [], account?: string) => {
  const kept = sessionStorage.getItem(WORKOUT_DRAFT_KEY);
  cleanup();
  if (kept) sessionStorage.setItem(WORKOUT_DRAFT_KEY, kept);
  return setup(workouts, account);
};

/** Botão da biblioteca pelo nome exato do exercício (o nome acessível inclui o grupo muscular). */
const libraryButton = (name: string) =>
  screen
    .getAllByRole("button")
    .find((b) => b.hasAttribute("aria-pressed") && within(b).queryByText(name) !== null)!;

beforeEach(() => {
  router.params = {};
  router.navigate.mockReset();
  sessionStorage.clear();
});

describe("WorkoutForm (novo)", () => {
  it("sem nome não deixa criar", () => {
    setup();
    expect(screen.getByRole("button", { name: "Criar treino" })).toBeDisabled();
  });

  it("monta o treino com os exercícios escolhidos, na ordem, e abre o treino criado", async () => {
    const store = setup();
    await userEvent.type(screen.getByLabelText("Nome do treino"), "Peito");
    await userEvent.click(libraryButton("Supino reto"));
    await userEvent.click(libraryButton("Crucifixo"));
    expect(screen.getByText("2 exercícios")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Subir Crucifixo" }));
    await userEvent.click(screen.getByRole("button", { name: "Criar treino" }));
    expect(store.addWorkout).toHaveBeenCalledWith("Peito", ["ex-crucifixo", "ex-supino-reto"]);
    expect(router.navigate).toHaveBeenCalledWith("/app/treino/novo", { replace: true });
  });

  it("a busca filtra a biblioteca", async () => {
    setup();
    await userEvent.type(screen.getByLabelText("Buscar exercício"), "supino");
    const names = screen
      .getAllByRole("button", { pressed: false })
      .map((b) => b.textContent ?? "")
      .filter(Boolean);
    expect(names.length).toBeGreaterThan(0);
    expect(names.every((n) => n.toLowerCase().includes("supino"))).toBe(true);
  });

  it("a busca não liga para acentos", async () => {
    setup();
    await userEvent.type(screen.getByLabelText("Buscar exercício"), "triceps");
    expect(screen.getAllByRole("button", { pressed: false })).toHaveLength(6);
  });

  it("clicar de novo no exercício tira ele do treino", async () => {
    setup();
    const supino = libraryButton("Supino reto");
    await userEvent.click(supino);
    expect(supino).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Remover Supino reto" }));
    expect(supino).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByText("Ordem do treino")).toBeNull();
  });
});

describe("WorkoutForm (foco e anúncios)", () => {
  const editPush = () => {
    router.params = { id: "w1" };
    return setup([push]);
  };

  it("o botão Descer continua com o foco quando o exercício chega ao fim", async () => {
    editPush();
    const descer = screen.getByRole("button", { name: "Descer Supino reto" });
    await userEvent.click(descer);
    expect(descer).toHaveFocus();
    expect(descer).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Supino reto: posição 2 de 2");
  });

  it("na ponta, o clique não mexe na ordem e avisa", async () => {
    const store = editPush();
    const subir = screen.getByRole("button", { name: "Subir Supino reto" });
    await userEvent.click(subir);
    expect(subir).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("Supino reto já é o primeiro");
    await userEvent.click(screen.getByRole("button", { name: "Salvar treino" }));
    expect(store.updateWorkout).toHaveBeenCalledWith("w1", { name: "Push", exerciseIds: ["ex-supino-reto", "ex-crucifixo"] }, shown);
  });

  it("remover leva o foco ao exercício vizinho e, com a lista vazia, à busca", async () => {
    editPush();
    await userEvent.click(screen.getByRole("button", { name: "Remover Crucifixo" }));
    expect(screen.getByRole("button", { name: "Remover Supino reto" })).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("Crucifixo removido do treino");
    await userEvent.click(screen.getByRole("button", { name: "Remover Supino reto" }));
    expect(screen.getByLabelText("Buscar exercício")).toHaveFocus();
  });

  it("remover o primeiro leva o foco ao seguinte", async () => {
    editPush();
    await userEvent.click(screen.getByRole("button", { name: "Remover Supino reto" }));
    expect(screen.getByRole("button", { name: "Remover Crucifixo" })).toHaveFocus();
  });
});

describe("WorkoutForm (rascunho)", () => {
  const nameField = () => screen.getByLabelText("Nome do treino");

  it("recarregar a página devolve o treino que estava sendo montado", async () => {
    setup();
    await userEvent.type(nameField(), "Peito");
    await userEvent.click(libraryButton("Crucifixo"));
    const store = reload();
    expect(nameField()).toHaveValue("Peito");
    await userEvent.click(screen.getByRole("button", { name: "Criar treino" }));
    expect(store.addWorkout).toHaveBeenCalledWith("Peito", ["ex-crucifixo"]);
    // salvo: nada volta
    reload();
    expect(nameField()).toHaveValue("");
  });

  it("não aparece para outra conta nem em outro treino", async () => {
    setup();
    await userEvent.type(nameField(), "Peito");
    reload([], "bia");
    expect(nameField()).toHaveValue("");

    sessionStorage.clear();
    reload();
    await userEvent.type(nameField(), "Peito");
    router.params = { id: "w1" };
    reload([push]);
    expect(nameField()).toHaveValue("Push");
  });

  it("na edição, volta sobre o treino em que foi feito, e não sobre um que mudou depois", async () => {
    router.params = { id: "w1" };
    setup([push]);
    await userEvent.type(nameField(), " pesado");
    reload([push]);
    expect(nameField()).toHaveValue("Push pesado");
    reload([{ ...push, exerciseIds: ["ex-voador"] }]);
    expect(nameField()).toHaveValue("Push");
    expect(screen.getByText("1 exercício")).toBeInTheDocument();
  });

  it("sair da tela pelo app descarta o rascunho, mas a tela guardada continua preenchida", async () => {
    const { show } = setup();
    await userEvent.type(nameField(), "Peito");
    show("hidden");
    expect(sessionStorage.getItem(WORKOUT_DRAFT_KEY)).toBeNull();
    show("visible");
    expect(nameField()).toHaveValue("Peito");
  });

  it("dois toques criam um treino só, e a tela guardada recomeça vazia", async () => {
    const { addWorkout, show } = setup();
    await userEvent.type(nameField(), "Peito");
    await userEvent.dblClick(screen.getByRole("button", { name: "Criar treino" }));
    expect(addWorkout).toHaveBeenCalledTimes(1);
    show("hidden");
    show("visible");
    expect(nameField()).toHaveValue("");
    await userEvent.type(nameField(), "Costas");
    await userEvent.click(screen.getByRole("button", { name: "Criar treino" }));
    expect(addWorkout).toHaveBeenLastCalledWith("Costas", []);
  });
});

describe("WorkoutForm (editando)", () => {
  it("carrega o treino, salva as mudanças e volta", async () => {
    router.params = { id: "w1" };
    const store = setup([push]);
    expect(screen.getByLabelText("Nome do treino")).toHaveValue("Push");
    expect(screen.getByRole("button", { name: "Subir Supino reto" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(screen.getByRole("button", { name: "Descer Supino reto" }));
    await userEvent.click(screen.getByRole("button", { name: "Salvar treino" }));
    expect(store.updateWorkout).toHaveBeenCalledWith("w1", { name: "Push", exerciseIds: ["ex-crucifixo", "ex-supino-reto"] }, shown);
    expect(router.navigate).toHaveBeenCalledWith(-1);
  });

  it("com o formulário intocado, mostra o que outro aparelho mudou", async () => {
    router.params = { id: "w1" };
    const store = setup([push]);
    const theirs = { name: "Peito", exerciseIds: ["ex-supino-reto"] };
    store.refresh([{ ...push, ...theirs }]);
    expect(screen.getByLabelText("Nome do treino")).toHaveValue("Peito");
    expect(screen.queryByRole("button", { name: "Subir Crucifixo" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Salvar treino" }));
    expect(store.updateWorkout).toHaveBeenCalledWith("w1", theirs, theirs);
  });

  it("no meio de uma mudança, mantém o que foi digitado e compara com o que a pessoa viu", async () => {
    router.params = { id: "w1" };
    const store = setup([push]);
    await userEvent.type(screen.getByLabelText("Nome do treino"), " A");
    store.refresh([{ ...push, exerciseIds: ["ex-supino-reto"] }]);
    expect(screen.getByLabelText("Nome do treino")).toHaveValue("Push A");
    await userEvent.click(screen.getByRole("button", { name: "Salvar treino" }));
    expect(store.updateWorkout).toHaveBeenCalledWith("w1", { name: "Push A", exerciseIds: push.exerciseIds }, shown);
  });

  it("depois de salvar, a próxima mudança é comparada com o que foi salvo", async () => {
    router.params = { id: "w1" };
    const store = setup([push]);
    const name = screen.getByLabelText("Nome do treino");
    await userEvent.type(name, " A");
    store.refresh([{ ...push, name: "Push A" }]);
    await userEvent.type(name, "B");
    await userEvent.click(screen.getByRole("button", { name: "Salvar treino" }));
    expect(store.updateWorkout).toHaveBeenCalledWith("w1", { ...shown, name: "Push AB" }, { ...shown, name: "Push A" });
  });

  it("treino que não existe redireciona para a lista", () => {
    router.params = { id: "sumiu" };
    setup([push]);
    expect(screen.getByText("redirecionado para /app/treinos")).toBeInTheDocument();
  });
});
