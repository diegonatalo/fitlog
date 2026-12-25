import { WORKOUT_DRAFT_KEY } from "@/lib/storage";

/** O que a pessoa preencheu no formulário do treino. */
export type WorkoutDraft = { name: string; exerciseIds: string[] };

/**
 * De qual formulário é o rascunho: a conta, o treino em edição (ausente num treino novo) e como
 * ele estava salvo ao abrir. Se o treino mudou nesse meio-tempo, o rascunho não volta por cima.
 */
export type DraftOf = { owner: string; workoutId?: string; base: WorkoutDraft };

const idOf = ({ owner, workoutId, base }: DraftOf) =>
  JSON.stringify([owner, workoutId ?? null, base.name, base.exerciseIds]);

/*
 * O rascunho do treino fica no sessionStorage: sobrevive a recarregar a página e ao celular
 * descartar a aba, e some com ela. Sem acesso ao armazenamento, só não há rascunho.
 */

export function readWorkoutDraft(of: DraftOf): WorkoutDraft | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(WORKOUT_DRAFT_KEY) ?? "null");
    if (saved?.of !== idOf(of) || typeof saved.name !== "string" || !Array.isArray(saved.exerciseIds)) return null;
    return { name: saved.name, exerciseIds: saved.exerciseIds.filter((id: unknown) => typeof id === "string") };
  } catch {
    return null;
  }
}

/** Guarda o rascunho; igual ao que está salvo, não há o que guardar. */
export function writeWorkoutDraft(of: DraftOf, draft: WorkoutDraft) {
  if (idOf({ ...of, base: draft }) === idOf(of)) return clearWorkoutDraft();
  try {
    sessionStorage.setItem(WORKOUT_DRAFT_KEY, JSON.stringify({ of: idOf(of), ...draft }));
  } catch {
    // sem espaço ou sem acesso: o formulário segue sem rascunho
  }
}

export function clearWorkoutDraft() {
  try {
    sessionStorage.removeItem(WORKOUT_DRAFT_KEY);
  } catch {
    // sem acesso ao armazenamento: não há o que apagar
  }
}
