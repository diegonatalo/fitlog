"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  MagnifyingGlassIcon,
  XIcon,
} from "@phosphor-icons/react";
import { Navigate, useNavigate, useParams } from "@/lib/router";
import { MuscleBadge } from "@/components/muscle-badge";
import { EXERCISES, getExercise, matchesSearch } from "@/lib/exercises";
import { cn } from "@/lib/cn";
import { paths } from "@/lib/paths";
import { LIMITS } from "@/lib/validation";
import { clearWorkoutDraft, readWorkoutDraft, writeWorkoutDraft, type DraftOf, type WorkoutDraft } from "@/lib/workout-draft";
import type { Workout } from "@/types";
import { useAccount, useStore } from "@/hooks/use-store";

export const WorkoutForm = () => {
  const store = useStore();
  const { id } = useParams();
  const editing = id ? store.workouts.find((w) => w.id === id) : undefined;

  // remount when the edited workout changes so the form state restarts
  if (id && !editing) return <Navigate to={paths.workouts} replace />;
  return <WorkoutFormBody key={editing?.id ?? "new"} workoutId={editing?.id} />;
};

const fieldsOf = (workout?: Workout): WorkoutDraft => ({
  name: workout?.name ?? "",
  exerciseIds: workout?.exerciseIds ?? [],
});

const sameFields = (a: WorkoutDraft, b: WorkoutDraft) =>
  a.name === b.name && a.exerciseIds.join() === b.exerciseIds.join();

const WorkoutFormBody = ({ workoutId }: { workoutId?: string }) => {
  // id por instância: o Next guarda telas anteriores escondidas na página
  const nameId = useId();
  const store = useStore();
  const navigate = useNavigate();
  const editing = workoutId
    ? store.workouts.find((w) => w.id === workoutId)
    : undefined;
  const account = useAccount();
  // o treino como o formulário o mostrou, a base de comparação do que a pessoa mudou
  const [base, setBase] = useState(() => fieldsOf(editing));
  // o que a pessoa mudou em relação ao que está salvo volta se a página recarregar
  const draftOf = useMemo<DraftOf>(
    () => ({
      owner: account.id,
      workoutId,
      base,
    }),
    [account.id, workoutId, base],
  );
  const [initial] = useState(() => readWorkoutDraft(draftOf) ?? draftOf.base);
  const [name, setName] = useState(initial.name);
  const [selected, setSelected] = useState(initial.exerciseIds);
  // o treino mudou por baixo (salvo aqui, ou em outro aparelho): o formulário acompanha, a não
  // ser que a pessoa esteja no meio de uma mudança, que continua comparada com o que ela viu
  const current = fieldsOf(editing);
  const form = { name: name.trim(), exerciseIds: selected };
  if (editing && !sameFields(current, base) && (sameFields(form, base) || sameFields(form, current))) {
    setBase(current);
    setName(current.name);
    setSelected(current.exerciseIds);
  }
  const saved = useRef(false);
  const [query, setQuery] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const removeButtons = useRef(new Map<string, HTMLButtonElement>());
  const searchRef = useRef<HTMLInputElement>(null);
  // after a removal: id of the neighbour whose "Remover" gets focus, null for
  // the search field (empty list), undefined when there is nothing to do
  const focusAfterRemove = useRef<string | null | undefined>(undefined);

  const picked = selected
    .map((exId) => getExercise(exId))
    .filter((e): e is NonNullable<typeof e> => Boolean(e));

  const filtered = useMemo(() => {
    return [...EXERCISES]
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
      .filter((e) => matchesSearch(e, query));
  }, [query]);

  const toggle = (exId: string) =>
    setSelected((prev) =>
      prev.includes(exId) ? prev.filter((x) => x !== exId) : [...prev, exId],
    );

  useEffect(() => {
    if (!saved.current) writeWorkoutDraft(draftOf, { name, exerciseIds: selected });
  }, [draftOf, name, selected]);

  // Sair da tela pelo app descarta o rascunho. O Next guarda a tela escondida: voltando a ela,
  // o que estava preenchido continua lá, menos depois de criar o treino, que recomeça do zero.
  useLayoutEffect(
    () => () => {
      clearWorkoutDraft();
      const created = saved.current && !workoutId;
      saved.current = false;
      if (!created) return;
      setName("");
      setSelected([]);
      setQuery("");
    },
    [workoutId],
  );

  useEffect(() => {
    const target = focusAfterRemove.current;
    if (target === undefined) return;
    focusAfterRemove.current = undefined;
    (target ? removeButtons.current.get(target) : searchRef.current)?.focus();
  }, [selected]);

  // the buttons at the ends stay focusable (aria-disabled, not disabled):
  // a disabled button would drop the focus to <body> right after the move
  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    const ex = picked[index];
    if (target < 0 || target >= picked.length) {
      setAnnouncement(`${ex.name} já é o ${delta < 0 ? "primeiro" : "último"}`);
      return;
    }
    setSelected((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setAnnouncement(`${ex.name}: posição ${target + 1} de ${picked.length}`);
  };

  const remove = (index: number) => {
    const ex = picked[index];
    focusAfterRemove.current = (picked[index + 1] ?? picked[index - 1])?.id ?? null;
    toggle(ex.id);
    setAnnouncement(`${ex.name} removido do treino`);
  };

  const canSave = name.trim().length > 0;

  const save = () => {
    // um segundo toque antes de a tela trocar criaria o treino duas vezes
    if (!canSave || saved.current) return;
    saved.current = true;
    clearWorkoutDraft();
    // drop ids of exercises that no longer exist
    const exerciseIds = selected.filter((exId) => getExercise(exId));
    if (editing) {
      store.updateWorkout(editing.id, { name, exerciseIds }, base);
      navigate(-1);
    } else {
      const wk = store.addWorkout(name, exerciseIds);
      if (wk) navigate(paths.workout(wk.id), { replace: true });
      else navigate(-1);
    }
  };

  return (
    <div className="flex flex-col gap-5 pb-20">
      <div>
        <label className="mb-2 block font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground" htmlFor={nameId}>
          Nome do treino
        </label>
        <input
          id={nameId}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={LIMITS.name}
          autoFocus
          placeholder="Ex: Treino A — Peito e Tríceps"
          className="h-14 w-full rounded-2xl border border-field bg-card px-4 text-[17px] font-bold outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      <p role="status" className="sr-only">
        {announcement}
      </p>

      {picked.length > 0 && (
        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Ordem do treino</span>
            <span className="font-mono text-xs text-muted-foreground">
              {picked.length} {picked.length === 1 ? "exercício" : "exercícios"}
            </span>
          </div>
          <ol className="overflow-hidden rounded-[22px] border border-border bg-card">
            {picked.map((ex, i) => (
              <li
                key={ex.id}
                className={cn("flex items-center gap-2 py-2.5 pr-2.5 pl-4", i > 0 && "border-t border-border")}
              >
                <span className="w-6 shrink-0 font-mono text-xs text-muted-foreground">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0 flex-1 truncate font-bold">
                  {ex.name}
                </span>
                <button
                  onClick={() => move(i, -1)}
                  aria-disabled={i === 0}
                  aria-label={`Subir ${ex.name}`}
                  className="grid size-9 place-items-center rounded-[10px] bg-muted text-foreground/80 hover:text-foreground aria-disabled:cursor-not-allowed aria-disabled:opacity-30"
                >
                  <ArrowUpIcon size={16} weight="bold" />
                </button>
                <button
                  onClick={() => move(i, 1)}
                  aria-disabled={i === picked.length - 1}
                  aria-label={`Descer ${ex.name}`}
                  className="grid size-9 place-items-center rounded-[10px] bg-muted text-foreground/80 hover:text-foreground aria-disabled:cursor-not-allowed aria-disabled:opacity-30"
                >
                  <ArrowDownIcon size={16} weight="bold" />
                </button>
                <button
                  ref={(el) => {
                    if (el) removeButtons.current.set(ex.id, el);
                    else removeButtons.current.delete(ex.id);
                  }}
                  onClick={() => remove(i)}
                  aria-label={`Remover ${ex.name}`}
                  className="grid size-9 place-items-center rounded-[10px] text-destructive hover:bg-destructive/10"
                >
                  <XIcon size={16} weight="bold" />
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div>
        <div className="mb-2 flex items-baseline justify-between">
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Adicionar da biblioteca</span>
        </div>

        <>
            <div className="relative mb-3">
              <MagnifyingGlassIcon
                size={18}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar exercício..."
                aria-label="Buscar exercício"
                className="h-13 w-full rounded-2xl border border-field bg-card pl-11 pr-4 text-base outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <ul className="flex flex-col gap-2">
              {filtered.map((ex) => {
                const on = selected.includes(ex.id);
                return (
                  <li key={ex.id}>
                    <button
                      onClick={() => toggle(ex.id)}
                      aria-pressed={on}
                      className={cn(
                        "flex min-h-14 w-full items-center gap-3 rounded-[18px] border px-4 py-2.5 text-left transition-colors",
                        on
                          ? "border-[1.5px] border-accent bg-accent/10"
                          : "border-border bg-card hover:bg-muted/50",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-6 shrink-0 place-items-center rounded-lg border-[1.5px] transition-colors",
                          on
                            ? "border-accent bg-accent text-accent-foreground"
                            : "border-input bg-background",
                        )}
                      >
                        {on && <CheckIcon size={16} weight="bold" />}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-bold">
                        {ex.name}
                      </span>
                      <MuscleBadge group={ex.muscleGroup} />
                    </button>
                  </li>
                );
              })}
            </ul>
        </>
      </div>

      <button
        onClick={save}
        disabled={!canSave}
        data-sticky-bottom
        className="sticky bottom-4 h-14 w-full rounded-[18px] bg-primary text-base font-extrabold text-primary-foreground shadow-[0_12px_40px_rgb(0_0_0/0.4)] transition-opacity font-stretch-semi-expanded disabled:cursor-not-allowed disabled:opacity-40"
      >
        {editing ? "Salvar treino" : "Criar treino"}
      </button>
    </div>
  );
};
