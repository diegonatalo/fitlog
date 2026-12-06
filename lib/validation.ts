/*
 * Limits and rules for the app's records, used by the screens and by the schemas
 * (`lib/schema.ts`). No zod here, so the browser doesn't load it for these constants.
 */

/**
 * Limits on the size of each record. The screens enforce the same text
 * limits; longer text is cut, longer lists too. How many records one account
 * keeps is capped by RECORD_LIMITS.
 */
export const LIMITS = {
  id: 64,
  name: 80,
  setNote: 120,
  sessionNote: 500,
  exercisesPerWorkout: 200,
  scheduleDays: 3000,
  repeatRules: 500,
} as const;

/**
 * How many records one account keeps, so a script cannot fill the database.
 * Far above real use: 50 thousand sets are 20 sets a day, four days a week,
 * for twelve years. Editing what exists is always allowed; only new records
 * are refused, with a message on the screen.
 */
export const RECORD_LIMITS = {
  sets: 50_000,
  sessions: 5_000,
  cardioSessions: 5_000,
  workouts: 500,
} as const;

export type RecordKind = keyof typeof RECORD_LIMITS;

/** Whether one more record of this kind would go over the account's limit. */
export const atRecordLimit = (kind: RecordKind, count: number) => count >= RECORD_LIMITS[kind];

/**
 * How many saves (any Server Action that writes) one account makes per window, counted
 * in the database (`rate_limit`, the same table as the login limit) so every server
 * instance shares the count. Far above real use: a set every few seconds is 20 a minute,
 * and a queue kept offline for a whole workout is replayed in well under 300 saves.
 * Past it, the save waits and is sent again; nothing is lost.
 */
export const WRITE_LIMIT = { windowMs: 60_000, max: 300 } as const;

/** The account's counter in `rate_limit` (Better Auth's own keys start with an IP). */
export const writeLimitKey = (userId: string) => `fitlog:writes:${userId}`;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A new record created on a device longer ago than this is refused as a conflict. A
 * create only arrives that late from a queue left in a browser without signal for a
 * month, and by then the id of a record deleted since might no longer be in
 * `deleted_records`.
 */
export const STALE_CREATE_DAYS = 30;
export const STALE_CREATE_MS = STALE_CREATE_DAYS * DAY_MS;

/**
 * How long the id of a deleted record stays in `deleted_records`: a month past
 * STALE_CREATE_MS, for a device clock that is behind. Older ids are pruned.
 */
export const DELETED_KEEP_MS = STALE_CREATE_MS + 30 * DAY_MS;

/** Whether a new record created at `createdAt` is too old to be accepted (STALE_CREATE_MS). */
export const isStaleCreate = (createdAt: number, now: number) => createdAt < now - STALE_CREATE_MS;
