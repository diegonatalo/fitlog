import type { LoadType, WorkoutSet } from "@/types";

/** Heaviest set; ties go to the one with more reps. */
export function bestSet(sets: WorkoutSet[], loadType: LoadType) {
  let best: WorkoutSet | null = null;
  for (const s of sets) {
    if (s.loadType !== loadType) continue;
    if (
      !best ||
      s.load > best.load ||
      (s.load === best.load && s.reps > best.reps)
    ) {
      best = s;
    }
  }
  return best;
}

/** Epley formula, rounded to the nearest 0.5. */
export function estimateOneRepMax(load: number, reps: number) {
  const raw = reps <= 1 ? load : load * (1 + reps / 30);
  return Math.round(raw * 2) / 2;
}

/** Above this many reps the Epley formula overshoots: the set does not count for the best 1RM. */
export const ONE_REP_MAX_REPS = 12;

/**
 * Best estimated 1RM among the sets of a load type: the Epley estimate of every
 * set, not only of the heaviest one, so 90 kg x 10 (120 kg) beats 100 kg x 1
 * (100 kg). Sets without a positive load or reps, or with more than ONE_REP_MAX_REPS,
 * are ignored; null when no set counts.
 */
export function bestOneRepMax(sets: WorkoutSet[], loadType: LoadType) {
  let best: number | null = null;
  for (const s of sets) {
    if (s.loadType !== loadType) continue;
    if (!Number.isFinite(s.load) || !Number.isFinite(s.reps)) continue;
    if (s.load <= 0 || s.reps < 1 || s.reps > ONE_REP_MAX_REPS) continue;
    const estimate = estimateOneRepMax(s.load, s.reps);
    if (best === null || estimate > best) best = estimate;
  }
  return best;
}

/**
 * Sets that beat every earlier set made with the same equipment (or, for
 * sets logged before equipment existed, the same load type). The very first set
 * of an exercise is not a record, there is nothing to beat yet.
 */
export function recordIds(sets: WorkoutSet[]) {
  const chronological = [...sets].sort((a, b) => a.createdAt - b.createdAt);
  const maxByKind = new Map<string, number>();
  const ids = new Set<string>();
  for (const s of chronological) {
    const kind = s.equipment ?? s.loadType;
    const max = maxByKind.get(kind);
    if (max !== undefined && s.load > max) ids.add(s.id);
    if (max === undefined || s.load > max) maxByKind.set(kind, s.load);
  }
  return ids;
}

/**
 * Recordes de séries de vários exercícios: cada série só compete com as do
 * mesmo exercício (`recordIds` sozinho compararia uma rosca com um agachamento).
 */
export function recordIdsByExercise(sets: WorkoutSet[]) {
  const byExercise = new Map<string, WorkoutSet[]>();
  for (const s of sets) {
    const list = byExercise.get(s.exerciseId);
    if (list) list.push(s);
    else byExercise.set(s.exerciseId, [s]);
  }
  const ids = new Set<string>();
  for (const list of byExercise.values()) {
    for (const id of recordIds(list)) ids.add(id);
  }
  return ids;
}

export function isNewRecord(
  previous: WorkoutSet[],
  loadType: LoadType,
  load: number,
) {
  let max: number | null = null;
  for (const s of previous) {
    if (s.loadType === loadType && (max === null || s.load > max)) max = s.load;
  }
  return max !== null && load > max;
}

export type DailyBest = {
  day: number;
  load: number;
};

/** Best load per calendar day, oldest first. */
export function dailyBest(sets: WorkoutSet[], loadType: LoadType) {
  const byDay = new Map<number, number>();
  for (const s of sets) {
    if (s.loadType !== loadType) continue;
    const d = new Date(s.createdAt);
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    byDay.set(day, Math.max(byDay.get(day) ?? 0, s.load));
  }
  return [...byDay.entries()]
    .map(([day, load]): DailyBest => ({ day, load }))
    .sort((a, b) => a.day - b.day);
}
