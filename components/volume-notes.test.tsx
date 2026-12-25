import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StoreContext } from "@/hooks/use-store";
import { useWorkoutStore, type Persistence } from "@/hooks/use-workout-store";
import type { AppData } from "@/lib/schema";
import type { WorkoutSet } from "@/types";

vi.mock("@/lib/router", () => ({
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
  Navigate: () => null,
  useNavigate: () => vi.fn(),
  useParams: () => ({ id: "ex-supino-reto" }),
}));

import { ExerciseDetail } from "@/components/exercise-detail";
import { HomePage } from "@/components/home-page";
import { ProgressPage } from "@/components/progress-page";

const persist = new Proxy({} as Persistence, { get: () => async () => {} });

// quarta-feira
const NOW = new Date(2026, 11, 23, 12).getTime();
const DAY = 86_400_000;

const set = (id: string, patch: Partial<WorkoutSet>): WorkoutSet => ({
  id,
  exerciseId: "ex-supino-reto",
  equipment: "barbell",
  loadType: "weight",
  load: 60,
  reps: 10,
  createdAt: NOW,
  ...patch,
});

const Harness = ({ sets, screen: Screen }: { sets: WorkoutSet[]; screen: () => React.ReactNode }) => {
  const initial: AppData = {
    sets,
    workouts: [],
    sessions: [],
    cardioSessions: [],
    cardioProfile: null,
    healthConsentAt: null,
    schedule: { days: [], rules: [] },
    restSeconds: 90,
  };
  return (
    <StoreContext value={useWorkoutStore(initial, persist)}>
      <Screen />
    </StoreContext>
  );
};

const open = (Screen: () => React.ReactNode, sets: WorkoutSet[]) => {
  vi.useFakeTimers({ now: NOW });
  act(() => void render(<Harness sets={sets} screen={Screen} />));
};

afterEach(() => vi.useRealTimers());

const plates = set("p", { exerciseId: "ex-supino-maquina", equipment: "machine", loadType: "plates", load: 12 });

describe("o que entra no volume", () => {
  it("Início e Progresso dizem que só as séries em kg contam, também com séries só de placas", () => {
    open(HomePage, [plates]);
    expect(screen.getByText("só séries em kg")).toBeInTheDocument();
    act(() => void render(<Harness sets={[plates]} screen={ProgressPage} />));
    expect(screen.getByText(/placas, peso corporal e tempo não entram/)).toBeInTheDocument();
  });

  it("a comparação do Início diz que é com os 7 dias anteriores", () => {
    open(HomePage, [set("a", {}), set("b", { createdAt: NOW - 8 * DAY, load: 30 })]);
    expect(screen.getByText(/100% vs 7 dias anteriores/)).toBeInTheDocument();
  });
});

describe("o que entra no 1RM estimado", () => {
  it("diz o limite de repetições, e uma série longa não muda a estimativa", () => {
    open(ExerciseDetail, [set("a", { load: 100, reps: 1 }), set("b", { load: 20, reps: 200 })]);
    expect(screen.getByText("1RM estimado 100 kg")).toBeInTheDocument();
    expect(screen.getByText("só séries de até 12 repetições")).toBeInTheDocument();
  });
});
