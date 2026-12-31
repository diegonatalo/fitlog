import type { CardioProfile, Plan, Schedule, Workout, WorkoutSession, WorkoutSet } from "@/types";
import { LIMITS } from "@/lib/validation";
import { CONFLICT, mergeList, mergeRecord, pick, same } from "@/lib/three-way";

/**
 * What a Server Action answers (lib/save-queue.ts decides what to do with each one).
 *
 * Final answers, where sending the same change again would get the same one:
 * - `conflict`: another device changed the same thing, and nothing was saved.
 * - `expired`: a new record reached the server longer than STALE_CREATE_MS after it was
 *   created (an offline queue or a device clock far behind), and it was not saved.
 * - `full`: the account reached its record limit (RECORD_LIMITS), and the new record was not saved.
 * - `invalid`: the server refused the data, and nothing was saved.
 *
 * Answers that pass with time, where the change waits and is sent again:
 * - `limited`: too many saves in a short time (WRITE_LIMIT).
 * - `signed-out`: this browser is no longer signed in to the account of the screen
 *   (the session expired, or another account signed in).
 */
export type SaveResult = "saved" | "conflict" | "expired" | "full" | "invalid" | "limited" | "signed-out";

export const mergeSet = mergeRecord<WorkoutSet>;

export const mergeProfile = mergeRecord<CardioProfile>;

/** The exercise list merges item by item, so two devices can each add one. */
export const mergeWorkout = (base: Workout | undefined, next: Workout, current: Workout | undefined): Workout | null => {
  if (!base || !current) return mergeRecord(base, next, current);
  const exerciseIds = mergeList(base.exerciseIds, next.exerciseIds, current.exerciseIds, (id) => id, (_, id) => id);
  // two valid edits together can pass the limit, and cutting would lose one
  if (!exerciseIds || exerciseIds.length > LIMITS.exercisesPerWorkout) return null;
  const rest = mergeRecord({ ...base, exerciseIds: [] }, { ...next, exerciseIds: [] }, { ...current, exerciseIds: [] });
  return rest && { ...rest, exerciseIds };
};

/**
 * Finishing what the other device already finished keeps the first time, and reopening what it
 * already reopened keeps its reopening. An end recorded before a reopening this screen had not
 * seen (it waited in a queue without signal) does not finish the workout again: it is a conflict.
 *
 * Finishing a session that was never saved creates it already finished: it was refused while in
 * progress because another device had one open, and a finished one breaks no rule. The caller
 * refuses the ids of deleted sessions, as for any new record.
 */
export const mergeSession = (
  base: WorkoutSession | undefined,
  next: WorkoutSession,
  current: WorkoutSession | undefined,
): WorkoutSession | null => {
  const finishing = base?.finishedAt === null && next.finishedAt !== null;
  if (finishing && !current) return next;
  if (!base || !current) return mergeRecord(base, next, current);
  const reopening = base.finishedAt !== null && next.finishedAt === null;
  if (finishing && current.finishedAt !== null) {
    return mergeRecord(base, { ...next, finishedAt: current.finishedAt }, current);
  }
  if (reopening && current.finishedAt === null) {
    return mergeRecord(base, { ...next, reopenedAt: current.reopenedAt }, current);
  }
  const reopenedSince = current.reopenedAt !== undefined && current.reopenedAt !== base.reopenedAt;
  if (finishing && reopenedSince && (next.finishedAt as number) <= (current.reopenedAt as number)) return null;
  return mergeRecord(base, next, current);
};

/** What a screen knew of a session when it asked to delete it. */
export type SeenSession = { finished: boolean; setIds: string[] };

/**
 * Whether deleting takes only what the screen showed. Not when the session was finished or
 * reopened elsewhere, nor when it has sets the screen had not seen. Without `seen` (a tab or
 * a queue from an older version), only an open session with no sets, which loses nothing.
 */
export const canDeleteSession = (seen: SeenSession | undefined, current: SeenSession): boolean => {
  const { finished, setIds } = seen ?? { finished: false, setIds: [] };
  const known = new Set(setIds);
  return finished === current.finished && current.setIds.every((id) => known.has(id));
};

/** An entry is its place in the calendar, and its value is the plan (setting it again makes a new id). */
const mergePlanned = <T extends { plan: Plan }>(base: T | undefined, next: T, current: T | undefined): T | null => {
  if (!current) return base ? null : next;
  if (!base) return same(next.plan, current.plan) ? current : null;
  const plan = pick(base.plan, next.plan, current.plan);
  return plan === CONFLICT ? null : { ...current, plan };
};

/** Merges by date, and by weekday and start for the repeats. */
export const mergeSchedule = (base: Schedule, next: Schedule, current: Schedule): Schedule | null => {
  const days = mergeList(base.days, next.days, current.days, (day) => day.date, mergePlanned);
  const rules = mergeList(base.rules, next.rules, current.rules, (rule) => `${rule.weekday}|${rule.from}`, mergePlanned);
  return days && rules && { days, rules };
};
