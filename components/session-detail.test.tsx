import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StoreContext } from "@/hooks/use-store";
import { useWorkoutStore, type Persistence, type Store } from "@/hooks/use-workout-store";
import type { AppData } from "@/lib/schema";
import type { WorkoutSession } from "@/types";

const navigate = vi.hoisted(() => vi.fn());
vi.mock("@/lib/router", () => ({
  useParams: () => ({ id: "s1" }),
  useNavigate: () => navigate,
  Navigate: () => null,
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
}));

import { SessionDetail } from "@/components/session-detail";

const persist = new Proxy({} as Persistence, { get: () => async () => {} });
const NOW = new Date(2026, 11, 25, 12, 0).getTime();
const at = (hour: number, minute = 0, day = 25) => new Date(2026, 11, day, hour, minute).getTime();

const finished: WorkoutSession = { id: "s1", workoutId: null, name: "Push", startedAt: at(10), finishedAt: at(11) };

/** O store a cada mudança, para conferir o que a tela pediu. */
const onStore = vi.fn<(store: Store) => void>();
const lastStore = () => onStore.mock.lastCall![0];

const Harness = ({ sessions }: { sessions: WorkoutSession[] }) => {
  const initial: AppData = {
    sets: [{ id: "a", exerciseId: "ex-supino-reto", sessionId: "s1", loadType: "weight", load: 60, reps: 10, createdAt: at(10, 5) }],
    workouts: [],
    sessions,
    cardioSessions: [],
    cardioProfile: null,
    healthConsentAt: null,
    schedule: { days: [], rules: [] },
    restSeconds: 90,
  };
  const store = useWorkoutStore(initial, persist);
  useEffect(() => onStore(store), [store]);
  return (
    <StoreContext value={store}>
      <SessionDetail />
    </StoreContext>
  );
};

const open = async (sessions: WorkoutSession[]) => {
  await act(async () => void render(<Harness sessions={sessions} />));
  return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
};

beforeEach(() => void vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true }));
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("SessionDetail: reabrir", () => {
  it("devolve o treino ao andamento, com as mesmas séries, e abre a tela dele", async () => {
    const user = await open([finished]);
    await user.click(screen.getByRole("button", { name: "Reabrir treino" }));
    expect(navigate).toHaveBeenCalledWith("/app/sessao/s1", { replace: true });
    expect(lastStore().activeSession?.id).toBe("s1");
    expect(lastStore().setsBySession.get("s1")).toHaveLength(1);
  });

  it("com outro treino em andamento, explica e leva até ele", async () => {
    await open([{ ...finished, id: "s2", name: "Pull", finishedAt: null }, finished]);
    expect(screen.queryByRole("button", { name: "Reabrir treino" })).toBeNull();
    expect(screen.getByText(/finalize ou descarte antes/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pull" })).toHaveAttribute("href", "/app/sessao/s2");
  });

  it("um treino de dias atrás não oferece reabrir, mas o término ainda pode ser corrigido", async () => {
    await open([{ ...finished, startedAt: at(10, 0, 20), finishedAt: at(11, 0, 20) }]);
    expect(screen.queryByRole("button", { name: "Reabrir treino" })).toBeNull();
    expect(screen.getByRole("button", { name: "Corrigir término" })).toBeInTheDocument();
  });
});

describe("SessionDetail: corrigir o término", () => {
  const field = () => screen.getByLabelText("Término do treino");

  it("muda a duração", async () => {
    const user = await open([finished]);
    expect(screen.getByText("1h")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Corrigir término" }));
    expect(field()).toHaveValue("2026-12-25T11:00");
    fireEvent.change(field(), { target: { value: "2026-12-25T10:45" } });
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByText("45 min")).toBeInTheDocument();
  });

  it("recusa um término antes do início, com o motivo", async () => {
    const user = await open([finished]);
    await user.click(screen.getByRole("button", { name: "Corrigir término" }));
    fireEvent.change(field(), { target: { value: "2026-12-25T09:00" } });
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(screen.getByRole("alert")).toHaveTextContent("O término não pode ser antes do início (10:00).");
    expect(lastStore().finishedSessions[0].finishedAt).toBe(finished.finishedAt);
  });
});
