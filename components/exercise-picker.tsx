import { useEffect, useRef, useState } from "react";
import { MagnifyingGlassIcon, PlusIcon } from "@phosphor-icons/react";
import type { Exercise } from "@/types";
import { MuscleBadge } from "@/components/muscle-badge";
import { EXERCISES } from "@/lib/exercises";

type ExercisePickerProps = {
  /** os exercícios que já estão no treino, fora da lista */
  exclude: string[];
  onPick: (exercise: Exercise) => void;
};

/**
 * Escolhe na biblioteca o próximo exercício de um treino sem lista pronta. Sem nenhum
 * exercício ainda, a busca já vem aberta; depois, abre por um botão.
 */
export const ExercisePicker = ({ exclude, onPick }: ExercisePickerProps) => {
  const first = exclude.length === 0;
  const [opened, setOpened] = useState(false);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  // o botão some ao abrir: o foco vai para a busca
  useEffect(() => {
    if (opened) searchRef.current?.focus();
  }, [opened]);

  const search = query.trim().toLowerCase();
  const items = EXERCISES.filter((e) => !exclude.includes(e.id) && e.name.toLowerCase().includes(search)).sort(
    (a, b) => a.name.localeCompare(b.name, "pt-BR"),
  );

  if (!first && !opened) {
    return (
      <button
        onClick={() => setOpened(true)}
        className="flex h-14 w-full items-center justify-center gap-2 rounded-[18px] border border-input bg-card font-extrabold hover:bg-muted/50"
      >
        <PlusIcon size={18} weight="bold" aria-hidden="true" /> Adicionar exercício
      </button>
    );
  }

  const pick = (exercise: Exercise) => {
    setOpened(false);
    setQuery("");
    onPick(exercise);
  };

  return (
    <section aria-label="Escolher exercício" className="flex flex-col gap-3">
      <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
        {first ? "Qual é o primeiro exercício?" : "Qual é o próximo exercício?"}
      </h2>
      <div className="relative">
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
          className="h-13 w-full rounded-2xl border border-field bg-card pl-11 pr-4 text-base outline-none focus:border-accent focus:ring-2 focus:ring-ring/40"
        />
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {items.length === 0 ? "Nenhum exercício encontrado." : ""}
      </p>
      <ul className="flex flex-col gap-2">
        {items.map((exercise) => (
          <li key={exercise.id}>
            <button
              onClick={() => pick(exercise)}
              className="flex min-h-14 w-full items-center gap-3 rounded-[18px] border border-border bg-card px-4 py-2.5 text-left hover:bg-muted/50"
            >
              <span className="min-w-0 flex-1 truncate font-bold">{exercise.name}</span>
              <MuscleBadge group={exercise.muscleGroup} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};
