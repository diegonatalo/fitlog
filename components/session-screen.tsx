"use client";

import { useId, useRef, useState } from "react";
import { Navigate, useNavigate, useParams } from "@/lib/router";
import { CaretRightIcon, CheckIcon, FlagIcon } from "@phosphor-icons/react";
import type { Exercise } from "@/types";
import { equipmentMeta } from "@/types";
import { getExercise, setsForEquipment } from "@/lib/exercises";
import { paths } from "@/lib/paths";
import { formatClock, formatSet } from "@/lib/format";
import { readRestSkipped, restToResume, saveRestSkipped } from "@/lib/rest";
import { previousSessionSets } from "@/lib/workout-stats";
import { isNewRecord } from "@/lib/stats";
import { LIMITS } from "@/lib/validation";
import { useStore } from "@/hooks/use-store";
import { useNow } from "@/hooks/use-now";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ExercisePicker } from "@/components/exercise-picker";
import { RestTimer } from "@/components/rest-timer";
import { SessionExerciseCard } from "@/components/session-exercise-card";
import { cn } from "@/lib/cn";

// só chamada num evento (salvar uma série, pular o descanso), nunca durante a renderização
const nowMs = () => Date.now();

export const SessionScreen = () => {
  const noteId = useId();
  const store = useStore();
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const now = useNow(1000);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  // ao abrir de novo (a página recarregou), o descanso da última série continua de onde estava
  const [restStartedAt, setRestStartedAt] = useState(() =>
    restToResume(store.setsBySession.get(id)?.at(-1)?.createdAt, store.restSeconds, readRestSkipped(), Date.now()),
  );
  const exerciseRef = useRef<HTMLDivElement>(null);
  const dismissRest = () => {
    saveRestSkipped(nowMs());
    setRestStartedAt(null);
    // o botão some com o cronômetro: o foco vai para o nome do exercício
    exerciseRef.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  };
  // o exercício aberto; sem escolha, o primeiro que ainda não tem série
  const [chosenId, setChosenId] = useState<string | null>(null);
  // ao abrir outro exercício pela lista, o foco vai para o nome dele (o botão da lista some)
  const [picked, setPicked] = useState(false);
  const pick = (exercise: Exercise) => {
    setChosenId(exercise.id);
    setPicked(true);
  };

  const session = store.sessions.find((s) => s.id === id);
  if (!session) return <Navigate to={paths.home} replace />;
  if (session.finishedAt !== null) {
    return <Navigate to={paths.sessionDetail(session.id)} replace />;
  }

  const workout = session.workoutId
    ? store.workouts.find((w) => w.id === session.workoutId)
    : null;
  const planned = (workout?.exerciseIds ?? [])
    .map((exId) => getExercise(exId))
    .filter((e): e is Exercise => Boolean(e));

  const sessionSets = store.setsBySession.get(session.id) ?? [];
  // os exercícios com série que não estão na lista do treino, na ordem em que foram feitos: todos,
  // sem lista pronta (o "Treino livre", ou um treino já apagado), ou os tirados dela no meio do treino
  const free = planned.length === 0;
  const outside = [...new Set([...sessionSets.map((s) => s.exerciseId), ...(free && chosenId ? [chosenId] : [])])]
    .filter((exId) => !planned.some((ex) => ex.id === exId))
    .map((exId) => getExercise(exId))
    .filter((e): e is Exercise => Boolean(e));
  const exercises = [...planned, ...outside];
  const setsOf = (exerciseId: string) => sessionSets.filter((s) => s.exerciseId === exerciseId);
  const active =
    exercises.find((ex) => ex.id === chosenId) ??
    exercises.find((ex) => setsOf(ex.id).length === 0) ??
    // no treino livre todos já têm série: continua no último
    (free ? exercises[exercises.length - 1] : exercises[0]);
  // uma série que chega de outro aparelho não troca o exercício aberto, com a carga já digitada
  if (active && chosenId === null) setChosenId(active.id);
  const totalSets = sessionSets.length;
  const startedExercises = exercises.filter((ex) =>
    sessionSets.some((s) => s.exerciseId === ex.id),
  ).length;

  const finish = () => {
    store.finishSession(session.id);
    navigate(paths.sessionDetail(session.id), { replace: true });
  };
  const askToFinish = () => (totalSets === 0 ? setConfirmEmpty(true) : finish());
  const discard = () => {
    store.removeSession(session.id);
    navigate(paths.home, { replace: true });
  };

  return (
    // telas largas: o exercício à esquerda; descanso, lista e observações à direita
    <div className="flex flex-col gap-4 pb-24 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[repeat(6,auto)_1fr] lg:items-start lg:gap-5 lg:pb-0">
      <div className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-4 lg:col-span-2 lg:p-5">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-accent-text">
              ● Ao vivo
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {totalSets}{" "}
              {totalSets === 1 ? "série registrada" : "séries registradas"}
            </p>
          </div>
          <p className="ml-auto font-mono text-4xl leading-none font-bold tabular-nums lg:text-5xl">
            <span className="sr-only">Tempo de treino: </span>
            {formatClock((now - session.startedAt) / 1000)}
          </p>
          <button
            onClick={askToFinish}
            className="hidden h-13 items-center gap-2 rounded-2xl border-[1.5px] border-accent-text px-5 font-extrabold text-accent-text lg:flex"
          >
            <FlagIcon size={18} weight="bold" />
            Finalizar treino
          </button>
        </div>
        {!free && (
          <div
            role="progressbar"
            aria-label="Exercícios começados"
            aria-valuemin={0}
            aria-valuemax={exercises.length}
            aria-valuenow={startedExercises}
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${exercises.length}, minmax(0, 1fr))` }}
          >
            {exercises.map((ex, i) => (
              <span
                key={ex.id}
                className={cn("h-1.5 rounded-full", i < startedExercises ? "bg-accent" : "bg-muted")}
              />
            ))}
          </div>
        )}
      </div>

      {restStartedAt !== null && (
        <div className="lg:col-start-2">
        <RestTimer
          key={restStartedAt}
          startedAt={restStartedAt}
          duration={store.restSeconds}
          onDurationChange={store.setRestSeconds}
          onDismiss={dismissRest}
        />
        </div>
      )}

      {active && (
        <>
          <div ref={exerciseRef} className="lg:col-start-1 lg:row-[2/-1]">
          <SessionExerciseCard
            key={active.id}
            focusTitle={picked}
            exercise={active}
            position={exercises.indexOf(active) + 1}
            total={exercises.length}
            sets={setsOf(active.id)}
            history={store.setsByExercise.get(active.id) ?? []}
            previous={previousSessionSets(store.setsByExercise.get(active.id) ?? [], session.id)}
            onAddSet={(equipment, load, reps) => {
              const loadType = equipmentMeta(equipment).loadType;
              const record = isNewRecord(
                setsForEquipment(store.setsByExercise.get(active.id) ?? [], active, equipment),
                loadType,
                load,
              );
              // fica neste exercício: sem isso, ele sairia de "sem séries" e a tela pularia para o próximo
              setChosenId(active.id);
              store.addSet(active.id, equipment, loadType, load, reps, session.id);
              setRestStartedAt(nowMs());
              return record;
            }}
            onUpdateSet={store.updateSet}
            onRemoveSet={store.removeSet}
          />
          </div>

          <div className="lg:col-start-2">
          <OtherExercises
            title="A seguir"
            items={exercises.filter((ex) => ex !== active && setsOf(ex.id).length === 0)}
            describe={(ex) => {
              const lastSet = store.setsByExercise.get(ex.id)?.[0];
              return lastSet ? `última vez ${formatSet(lastSet)}` : "sem registros ainda";
            }}
            onPick={pick}
            position={(ex) => exercises.indexOf(ex) + 1}
          />
          </div>
          <div className="lg:col-start-2">
          <OtherExercises
            title="Feitos"
            items={exercises.filter((ex) => ex !== active && setsOf(ex.id).length > 0)}
            describe={(ex) => {
              const n = setsOf(ex.id).length;
              return `${n} ${n === 1 ? "série" : "séries"}`;
            }}
            onPick={pick}
            position={(ex) => exercises.indexOf(ex) + 1}
            done
          />
          </div>
        </>
      )}

      {free && (
        <div className={active ? "lg:col-start-2" : "lg:col-start-1 lg:row-[2/-1]"}>
          <ExercisePicker exclude={exercises.map((ex) => ex.id)} onPick={pick} />
        </div>
      )}

      <div className="lg:col-start-2">
        <label
          htmlFor={noteId}
          className="mb-1.5 block text-xs font-medium text-muted-foreground"
        >
          Observações do treino (opcional)
        </label>
        <textarea
          id={noteId}
          value={session.note ?? ""}
          onChange={(e) =>
            store.updateSession(session.id, { note: e.target.value })
          }
          rows={2}
          maxLength={LIMITS.sessionNote}
          placeholder="Como foi o treino? Ritmo, cargas, o que ajustar..."
          className="w-full resize-none rounded-2xl border border-field bg-card px-4 py-3 text-base outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      <button
        onClick={askToFinish}
        data-sticky-bottom
        className="sticky bottom-4 lg:hidden flex h-14 w-full items-center justify-center gap-2.5 rounded-[18px] border-[1.5px] border-accent-text bg-background text-base font-extrabold text-accent-text shadow-[0_12px_40px_rgb(0_0_0/0.4)] font-stretch-semi-expanded"
      >
        <FlagIcon size={20} weight="bold" />
        Finalizar treino
      </button>

      <button
        onClick={() => setConfirmDiscard(true)}
        className="mx-auto text-sm font-medium text-muted-foreground underline-offset-4 hover:text-destructive hover:underline lg:col-start-2"
      >
        Descartar sessão
      </button>

      {confirmDiscard && (
        <ConfirmDialog
          title="Descartar sessão?"
          description="As séries registradas nesta sessão serão apagadas e o treino não irá para o histórico."
          confirmLabel="Descartar"
          cancelLabel="Continuar treino"
          onConfirm={discard}
          onCancel={() => setConfirmDiscard(false)}
        />
      )}
      {confirmEmpty && (
        <ConfirmDialog
          title="Descartar o treino vazio?"
          description="Nenhuma série foi registrada. Se você finalizar mesmo assim, ele conta como treino feito no histórico."
          confirmLabel="Descartar"
          cancelLabel="Continuar treino"
          onConfirm={discard}
          onCancel={() => setConfirmEmpty(false)}
          focusCancel
        >
          <button
            type="button"
            onClick={finish}
            className="h-13 w-full rounded-2xl border border-input font-bold hover:bg-muted"
          >
            Finalizar mesmo assim
          </button>
        </ConfirmDialog>
      )}
    </div>
  );
};

type OtherExercisesProps = {
  title: string;
  items: Exercise[];
  describe: (exercise: Exercise) => string;
  onPick: (exercise: Exercise) => void;
  position: (exercise: Exercise) => number;
  done?: boolean;
};

/** Os outros exercícios do treino, como botões que abrem cada um. */
const OtherExercises = ({ title, items, describe, onPick, position, done = false }: OtherExercisesProps) => {
  if (items.length === 0) return null;
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h2 className="mt-2 font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">{title}</h2>
      {items.map((ex) => (
        <button
          key={ex.id}
          onClick={() => onPick(ex)}
          className="flex min-h-16 items-center gap-3 rounded-[20px] border border-border bg-card px-4 text-left hover:bg-muted/50"
        >
          <span className="w-5 shrink-0 font-mono text-xs text-muted-foreground">
            {String(position(ex)).padStart(2, "0")}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-bold">{ex.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{describe(ex)}</span>
          </span>
          {done ? (
            <CheckIcon size={18} weight="bold" className="shrink-0 text-accent-text" aria-hidden="true" />
          ) : (
            <CaretRightIcon size={18} weight="bold" className="shrink-0 text-muted-foreground" aria-hidden="true" />
          )}
        </button>
      ))}
    </section>
  );
};

