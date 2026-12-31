import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CardioProfile,
  CardioSession,
  Equipment,
  LoadType,
  Plan,
  Schedule,
  Workout,
  WorkoutSession,
  WorkoutSet,
} from "@/types";
import { clearAppCache } from "@/hooks/use-app-cache";
import type { SaveResult, SeenSession } from "@/lib/merge";
import type { AppData } from "@/lib/schema";
import { uid } from "@/lib/storage";
import { clampRest } from "@/lib/rest";
import { applyPending, createRefusedSessions, type PendingOp } from "@/lib/pending-saves";
import { createSaveQueue, type SaveQueueState } from "@/lib/save-queue";
import {
  clearDay,
  removeWorkoutFromSchedule,
  setDayPlan,
  setRepeat,
  stopRepeat,
} from "@/lib/schedule";

export type Store = ReturnType<typeof useWorkoutStore>;

type Saving = Promise<SaveResult | void>;

/**
 * Where each change is saved. In the app these are the Server Actions. An edit also
 * sends how it was before, so a stale screen does not undo another device's save.
 */
export type Persistence = {
  saveSet: (set: WorkoutSet, before?: WorkoutSet) => Saving;
  deleteSet: (id: string) => Saving;
  saveWorkout: (workout: Workout, before?: Workout) => Saving;
  deleteWorkout: (id: string) => Saving;
  /** Ending a session also sends the ids of its sets: one refused at the start only gets in now. */
  saveSession: (session: WorkoutSession, before?: WorkoutSession, setIds?: string[]) => Saving;
  /** With the session as the screen showed it: one that changed on another device is kept. */
  deleteSession: (id: string, seen?: SeenSession) => Saving;
  saveCardioSession: (session: CardioSession) => Saving;
  deleteCardioSession: (id: string) => Saving;
  saveSchedule: (schedule: Schedule, before: Schedule) => Saving;
  saveCardioProfile: (profile: CardioProfile, before?: CardioProfile) => Saving;
  saveRestSeconds: (seconds: number) => Saving;
  /** The time is only for the screen: the server keeps its own. */
  giveHealthConsent: (at: number) => Saving;
  /** Erases the cardio profile and the cardio sessions. When it was asked: what was recorded after that stays. */
  revokeHealthConsent: (requestedAt?: number) => Saving;
  /** When it was asked and the schedule at the time: what was recorded after that stays. */
  clearAllData: (requestedAt?: number, schedule?: Schedule) => Saving;
};

/**
 * The person's data, kept in memory and saved in the background: the screen
 * updates at once and each change goes to `persist` through a queue, in order.
 * `saving` stays on until every change has arrived. If a save fails (no signal
 * at the gym), it stays at the head of the queue and is retried on its own, and
 * when the connection comes back; `syncError` is on meanwhile so the app can
 * offer "Tentar de novo". `syncConflict` turns on when another device changed
 * the same thing, `syncExpired` when a new record reached the server too late
 * (STALE_CREATE_MS), `syncFull` when the account reached its record limit, and
 * `syncInvalid` when the server refused a change. `sessionRefused` turns on when
 * a session started here was refused because another device already has one open:
 * it leaves the screen, and its sets stay without a session, as on the server. A refused
 * reopening shows the session finished again, with `syncConflict`. `sessionKept` turns on when
 * a session was not deleted because it had changed on another device.
 */
/**
 * Where the changes not saved yet are kept between visits (the browser, in the app):
 * they survive a reload or a closed tab and are sent again by the next tab.
 */
export type PendingStorage = {
  /**
   * Starts keeping this tab's queue. `restore` gets changes left by a tab that is
   * gone (this one before a reload, or another that was closed), now or later, to
   * show and send. `onReady` is called once the changes already there were restored
   * (or there were none). Returns a function that stops it.
   */
  start: (restore: (ops: PendingOp[]) => void, onReady: () => void) => () => void;
  /** Keeps what this tab still has to save. */
  save: (ops: PendingOp[]) => void;
};

/** How long the session note waits for the next key before it is saved. */
export const NOTE_DELAY_MS = 1_000;

/** How long leaving the account waits for the changes not saved yet. */
export const SAVE_PENDING_MS = 8_000;

/** Calls the Server Action of one queued change. */
const run = (persist: Persistence, op: PendingOp): Saving =>
  (persist[op.method] as (...args: unknown[]) => Saving)(...op.args);

type WorkoutFields = Pick<Workout, "name" | "exerciseIds">;

/** Counts the changes made here, to tell whether data read from the server is already old. */
const createCounter = () => {
  let count = 0;
  return { add: () => void (count += 1), read: () => count };
};

/** Changes that erase data the kept /app screens (public/sw.js) may still show. */
const erasesData = (op: PendingOp) => op.method === "clearAllData" || op.method === "revokeHealthConsent";

/**
 * `onSaved` gets each change the server accepted, before it leaves the queue, so a tab
 * closed in between does not lose it from the copy kept on the device.
 */
export function useWorkoutStore(
  initial: AppData,
  persist: Persistence,
  storage?: PendingStorage,
  onSaved?: (op: PendingOp) => Promise<void>,
) {
  const [sets, setSets] = useState(initial.sets);
  const [workouts, setWorkouts] = useState(initial.workouts);
  const [sessions, setSessions] = useState(initial.sessions);
  const [cardioSessions, setCardioSessions] = useState(initial.cardioSessions);
  const [cardioProfile, setCardioProfile] = useState(initial.cardioProfile);
  const [healthConsentAt, setHealthConsentAt] = useState(initial.healthConsentAt);
  const [schedule, setSchedule] = useState(initial.schedule);
  const [restSeconds, setRestSecondsState] = useState(initial.restSeconds);
  const [syncState, setSyncState] = useState<SaveQueueState>({
    pending: 0,
    failure: null,
    stuck: false,
    conflict: false,
    expired: false,
    full: false,
    invalid: false,
  });
  const [sessionRefused, setSessionRefused] = useState(false);
  const [sessionKept, setSessionKept] = useState(false);
  const [clearStatus, setClearStatus] = useState<"waiting" | "done" | null>(null);
  const [outdated, setOutdated] = useState(0);
  const [changes] = useState(createCounter);
  const [restored, setRestored] = useState(!storage);
  const [refusedSessions] = useState(createRefusedSessions);
  const [queue] = useState(() =>
    createSaveQueue<PendingOp>(setSyncState, {
      onQueueChange: (ops) => {
        changes.add();
        const clearing = ops.some((op) => op.method === "clearAllData");
        setClearStatus((prev) => (clearing ? "waiting" : prev === "waiting" ? null : prev));
        storage?.save(ops);
      },
      // without a connection the erasing waits, but the kept screens go now
      onWaiting: (ops) => {
        if (ops.some(erasesData)) void clearAppCache();
      },
      onResult: (op, result) => {
        // also after a wait: a screen opened meanwhile was kept with the old data
        if (erasesData(op) && (!result || result === "saved")) void clearAppCache();
        if (op.method === "clearAllData" && (!result || result === "saved")) setClearStatus("done");
        if (op.method !== "saveSession") return;
        const neverSaved = refusedSessions.neverSaved(op);
        if (result !== "conflict") return;
        const [{ id, finishedAt }, before] = op.args;
        if (before && !neverSaved) {
          // a refused reopening (another session is open elsewhere): it is still finished, as on the server
          if (finishedAt !== null || before.finishedAt === null) return;
          const { finishedAt: end, reopenedAt } = before;
          setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, finishedAt: end, reopenedAt } : s)));
          return;
        }
        // a new session is refused for being the second one open (or for having been deleted)
        setSessions((prev) => prev.filter((s) => s.id !== id));
        setSets((prev) => prev.map((s) => (s.sessionId === id ? { ...s, sessionId: undefined } : s)));
        setSessionRefused(true);
      },
    }),
  );

  /** Sends one queued change, and tells `onSaved` when the server accepted it. */
  const send = useCallback(
    async (op: PendingOp) => {
      const result = await run(persist, op);
      // not a refusal yet: nothing to warn about, and nothing leaves the screen
      if (result === "conflict" && refusedSessions.waitsForEnd(op, queue.items())) return;
      if (op.method === "deleteSession") {
        const kept = result === "conflict";
        setSessionKept(kept);
        // nothing typed here was lost: the screen only has to show the session as it is
        if (kept) return void setOutdated((n) => n + 1);
      }
      if (onSaved && !erasesData(op) && (!result || result === "saved")) await onSaved(op);
      return result;
    },
    [persist, onSaved, queue, refusedSessions],
  );

  // Changes left by a tab that is gone go on top of what is on screen, and are sent again.
  const [filler] = useState(initial);
  useEffect(() => {
    if (!storage) return;
    return storage.start((ops) => {
      // each field changes on its own, so the rest of `filler` is not used
      const over =
        <K extends keyof AppData>(key: K) =>
        (prev: AppData[K]) =>
          applyPending({ ...filler, [key]: prev }, ops)[key];
      setSets(over("sets"));
      setWorkouts(over("workouts"));
      setSessions(over("sessions"));
      setCardioSessions(over("cardioSessions"));
      setCardioProfile(over("cardioProfile"));
      setHealthConsentAt(over("healthConsentAt"));
      setSchedule(over("schedule"));
      setRestSecondsState(over("restSeconds"));
      for (const op of ops) queue.enqueue(() => send(op), op);
    }, () => setRestored(true));
  }, [storage, queue, send, filler]);

  // A conexão voltou: tenta de novo o que ficou na fila, sem esperar a próxima tentativa.
  useEffect(() => {
    const retry = () => queue.retryNow();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [queue]);

  /** Queues a change. It is sent when its turn comes and kept until the server has it. */
  const sync = useCallback((op: PendingOp) => queue.enqueue(() => send(op), op), [queue, send]);

  // The session note is on screen at once, but the keys are saved together: it waits for a
  // pause, or for the page to be left (then it goes to the queue, which the browser keeps).
  const waitingNote = useRef<{
    before: WorkoutSession;
    next: WorkoutSession;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  const [noteWaiting, setNoteWaiting] = useState(false);

  /** Takes the waiting note, which is then no longer saved by itself. */
  const takeNote = useCallback(() => {
    const waiting = waitingNote.current;
    if (!waiting) return null;
    clearTimeout(waiting.timer);
    waitingNote.current = null;
    setNoteWaiting(false);
    return waiting;
  }, []);

  /** Saves the waiting note now. */
  const flushNote = useCallback(() => {
    const waiting = takeNote();
    if (waiting) sync({ method: "saveSession", args: [waiting.next, waiting.before] });
  }, [takeNote, sync]);

  /** Sends everything now, for a while at most, and tells how many changes are still not saved. */
  const savePending = useCallback(async () => {
    flushNote();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise((resolve) => (timer = setTimeout(resolve, SAVE_PENDING_MS)));
    await Promise.race([queue.flush(), limit]);
    clearTimeout(timer);
    return queue.items().length;
  }, [flushNote, queue]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") flushNote();
    };
    window.addEventListener("pagehide", flushNote);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", flushNote);
      document.removeEventListener("visibilitychange", onHide);
      flushNote();
    };
  }, [flushNote]);

  const setRestSeconds = useCallback(
    (seconds: number) => {
      const next = clampRest(seconds);
      setRestSecondsState(next);
      sync({ method: "saveRestSeconds", args: [next] });
    },
    [sync],
  );

  /** Applies a schedule change and saves the result. */
  const changeSchedule = useCallback(
    (change: (prev: Schedule) => Schedule) => {
      const next = change(schedule);
      setSchedule(next);
      sync({ method: "saveSchedule", args: [next, schedule] });
    },
    [schedule, sync],
  );

  /* ---------- Sets ---------- */
  const addSet = useCallback(
    (
      exerciseId: string,
      equipment: Equipment,
      loadType: LoadType,
      load: number,
      reps: number,
      sessionId?: string,
    ) => {
      const set: WorkoutSet = {
        id: uid(),
        exerciseId,
        sessionId,
        equipment,
        loadType,
        load,
        reps,
        createdAt: Date.now(),
      };
      setSets((prev) => [set, ...prev]);
      sync({ method: "saveSet", args: [set] });
      return set;
    },
    [sync],
  );

  const updateSet = useCallback(
    (id: string, patch: Partial<Pick<WorkoutSet, "load" | "reps" | "note">>) => {
      const current = sets.find((s) => s.id === id);
      if (!current) return;
      const next: WorkoutSet = {
        ...current,
        ...patch,
        // only touch the note when the patch carries one
        note: "note" in patch ? patch.note?.trim() || undefined : current.note,
      };
      setSets((prev) => prev.map((s) => (s.id === id ? next : s)));
      sync({ method: "saveSet", args: [next, current] });
    },
    [sets, sync],
  );

  const removeSet = useCallback(
    (id: string) => {
      setSets((prev) => prev.filter((s) => s.id !== id));
      sync({ method: "deleteSet", args: [id] });
    },
    [sync],
  );

  /* ---------- Workouts ---------- */
  const addWorkout = useCallback(
    (name: string, exerciseIds: string[]) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const workout: Workout = {
        id: uid(),
        name: trimmed,
        exerciseIds,
        createdAt: Date.now(),
      };
      setWorkouts((prev) => [workout, ...prev]);
      sync({ method: "saveWorkout", args: [workout] });
      return workout;
    },
    [sync],
  );

  /** `shown` is the workout as the form showed it, which may be older than the one here now. */
  const updateWorkout = useCallback(
    (id: string, patch: Partial<WorkoutFields>, shown?: WorkoutFields) => {
      const current = workouts.find((w) => w.id === id);
      if (!current) return;
      const next: Workout = {
        ...current,
        ...patch,
        name: (patch.name ?? current.name).trim() || current.name,
      };
      setWorkouts((prev) => prev.map((w) => (w.id === id ? next : w)));
      sync({ method: "saveWorkout", args: [next, { ...current, ...shown }] });
    },
    [workouts, sync],
  );

  const removeWorkout = useCallback(
    (id: string) => {
      setWorkouts((prev) => prev.filter((w) => w.id !== id));
      // the server removes it from the saved schedule, which may be newer than this one
      setSchedule((prev) => removeWorkoutFromSchedule(prev, id));
      sync({ method: "deleteWorkout", args: [id] });
    },
    [sync],
  );

  /* ---------- Schedule ---------- */
  const planDay = useCallback(
    (date: string, plan: Plan, repeatWeekly: boolean, stopRepeating = false) =>
      changeSchedule((prev) => {
        // one change: the weekly rule ends on this date and the date gets its own plan
        const base = stopRepeating ? stopRepeat(prev, date, uid()) : prev;
        if (plan.type === "none") return clearDay(base, date);
        if (repeatWeekly) return setRepeat(base, date, plan, uid());
        return setDayPlan(base, date, plan);
      }),
    [changeSchedule],
  );

  /* ---------- Sessions ---------- */
  const activeSession = useMemo(
    () => sessions.find((s) => s.finishedAt === null) ?? null,
    [sessions],
  );

  /** Only one session can run at a time: starting again resumes the active one. */
  const startSession = useCallback(
    (workout: Workout | null) => {
      if (activeSession) return activeSession;
      const session: WorkoutSession = {
        id: uid(),
        workoutId: workout?.id ?? null,
        name: workout?.name ?? "Treino livre",
        startedAt: Date.now(),
        finishedAt: null,
      };
      setSessions((prev) => [session, ...prev]);
      sync({ method: "saveSession", args: [session] });
      return session;
    },
    [activeSession, sync],
  );

  /** Changes the session's times and saves them now. */
  const saveTimes = useCallback(
    (id: string, change: (current: WorkoutSession) => Pick<WorkoutSession, "finishedAt" | "reopenedAt">) => {
      const current = sessions.find((s) => s.id === id);
      if (!current) return;
      flushNote();
      const next: WorkoutSession = { ...current, ...change(current) };
      setSessions((prev) => prev.map((s) => (s.id === id ? next : s)));
      if (current.finishedAt !== null) return sync({ method: "saveSession", args: [next, current] });
      const setIds = sets.filter((s) => s.sessionId === id).map((s) => s.id);
      sync({ method: "saveSession", args: [next, current, setIds] });
    },
    [sessions, sets, flushNote, sync],
  );

  /** Ends the session now, or at `at` (correcting the time). With a clock that went back, the end is the start. */
  const finishSession = useCallback(
    (id: string, at?: number) =>
      saveTimes(id, ({ startedAt }) => ({ finishedAt: Math.max(startedAt, at ?? Date.now()) })),
    [saveTimes],
  );

  /** Puts a finished session back in progress; not while another one is, as only one can run at a time. */
  const reopenSession = useCallback(
    (id: string) => {
      if (activeSession) return;
      // never before the end being undone, even with a clock that went back
      saveTimes(id, ({ finishedAt }) => ({ finishedAt: null, reopenedAt: Math.max(finishedAt ?? 0, Date.now()) }));
    },
    [activeSession, saveTimes],
  );

  /** Saved after a pause (NOTE_DELAY_MS), not at each key. */
  const updateSession = useCallback(
    (id: string, patch: Partial<Pick<WorkoutSession, "note">>) => {
      const current = sessions.find((s) => s.id === id);
      if (!current) return;
      const next: WorkoutSession = { ...current, ...patch };
      setSessions((prev) => prev.map((s) => (s.id === id ? next : s)));
      if (waitingNote.current?.next.id !== id) flushNote();
      // compared on the server with the session before the first of these keys
      const before = takeNote()?.before ?? current;
      waitingNote.current = { before, next, timer: setTimeout(flushNote, NOTE_DELAY_MS) };
      setNoteWaiting(true);
    },
    [sessions, flushNote, takeNote],
  );

  const removeSession = useCallback(
    (id: string) => {
      // the note of a session being deleted has nowhere to go
      if (waitingNote.current?.next.id === id) takeNote();
      const seen: SeenSession = {
        finished: sessions.some((s) => s.id === id && s.finishedAt !== null),
        setIds: sets.filter((s) => s.sessionId === id).map((s) => s.id),
      };
      setSessions((prev) => prev.filter((s) => s.id !== id));
      setSets((prev) => prev.filter((s) => s.sessionId !== id));
      sync({ method: "deleteSession", args: [id, seen] });
    },
    [sessions, sets, sync, takeNote],
  );

  /* ---------- Cardio ---------- */
  const addCardioSession = useCallback(
    (data: Omit<CardioSession, "id" | "createdAt">) => {
      const session: CardioSession = {
        ...data,
        id: uid(),
        createdAt: Date.now(),
      };
      setCardioSessions((prev) => [session, ...prev]);
      sync({ method: "saveCardioSession", args: [session] });
      return session;
    },
    [sync],
  );

  const removeCardioSession = useCallback(
    (id: string) => {
      setCardioSessions((prev) => prev.filter((s) => s.id !== id));
      sync({ method: "deleteCardioSession", args: [id] });
    },
    [sync],
  );

  /** Peso, idade e sexo são dados de saúde: só se guardam com a autorização dada. */
  const saveCardioProfile = useCallback(
    (profile: CardioProfile) => {
      if (healthConsentAt === null) return;
      setCardioProfile(profile);
      sync({ method: "saveCardioProfile", args: [profile, cardioProfile ?? undefined] });
    },
    [cardioProfile, healthConsentAt, sync],
  );

  /* ---------- Health data consent (LGPD, art. 11, I) ---------- */
  const giveHealthConsent = useCallback(() => {
    if (healthConsentAt !== null) return;
    const at = Date.now();
    setHealthConsentAt(at);
    sync({ method: "giveHealthConsent", args: [at] });
  }, [healthConsentAt, sync]);

  /** Withdraws the consent and erases the health data: the profile and the cardio sessions. */
  const revokeHealthConsent = useCallback(() => {
    setHealthConsentAt(null);
    setCardioProfile(null);
    setCardioSessions([]);
    sync({ method: "revokeHealthConsent", args: [Date.now()] });
  }, [sync]);

  /* ---------- Bulk ---------- */
  /** Erases every record of the account; the account and the rest timer stay. */
  const clearAll = useCallback(() => {
    takeNote();
    setSets([]);
    setWorkouts([]);
    setSessions([]);
    setCardioSessions([]);
    setCardioProfile(null);
    setHealthConsentAt(null);
    setSchedule({ days: [], rules: [] });
    sync({ method: "clearAllData", args: [Date.now(), schedule] });
  }, [schedule, sync, takeNote]);

  /* ---------- Refresh ---------- */
  const refused = syncState.conflict || syncState.expired || syncState.full || syncState.invalid;
  /** With everything saved, the server has all that was done here; after a refusal, the screen still has what was not saved. */
  const canReplaceData = restored && syncState.pending === 0 && !noteWaiting && !refused;

  /** Shows the data just read from the server; `false` if something changed here since `since`. */
  const replaceData = useCallback(
    (data: AppData, since: number) => {
      if (changes.read() !== since || waitingNote.current) return false;
      setSets(data.sets);
      setWorkouts(data.workouts);
      setSessions(data.sessions);
      setCardioSessions(data.cardioSessions);
      setCardioProfile(data.cardioProfile);
      setHealthConsentAt(data.healthConsentAt);
      setSchedule(data.schedule);
      setRestSecondsState(data.restSeconds);
      return true;
    },
    [changes],
  );

  /* ---------- Derived ---------- */
  const setsByExercise = useMemo(() => {
    const map = new Map<string, WorkoutSet[]>();
    for (const s of sets) {
      const arr = map.get(s.exerciseId) ?? [];
      arr.push(s);
      map.set(s.exerciseId, arr);
    }
    for (const arr of map.values())
      arr.sort((a, b) => b.createdAt - a.createdAt);
    return map;
  }, [sets]);

  const setsBySession = useMemo(() => {
    const map = new Map<string, WorkoutSet[]>();
    for (const s of sets) {
      if (!s.sessionId) continue;
      const arr = map.get(s.sessionId) ?? [];
      arr.push(s);
      map.set(s.sessionId, arr);
    }
    for (const arr of map.values())
      arr.sort((a, b) => a.createdAt - b.createdAt);
    return map;
  }, [sets]);

  const finishedSessions = useMemo(
    () =>
      sessions
        .filter((s) => s.finishedAt !== null)
        .sort((a, b) => b.startedAt - a.startedAt),
    [sessions],
  );

  return {
    sets,
    workouts,
    sessions,
    setsByExercise,
    setsBySession,
    activeSession,
    finishedSessions,
    schedule,
    planDay,
    restSeconds,
    setRestSeconds,
    cardioSessions,
    cardioProfile,
    saveCardioProfile,
    healthConsentAt,
    giveHealthConsent,
    revokeHealthConsent,
    addCardioSession,
    removeCardioSession,
    addSet,
    updateSet,
    removeSet,
    addWorkout,
    updateWorkout,
    removeWorkout,
    startSession,
    finishSession,
    reopenSession,
    updateSession,
    removeSession,
    clearAll,
    /** "waiting" until the server erases everything, "done" after it; null if not asked or refused */
    clearStatus,
    /** true while the change at the head of the queue was not saved and waits for a retry */
    syncError: syncState.failure !== null,
    /** why it waits: no connection, too many saves, or this browser left the account */
    syncFailure: syncState.failure,
    /** the change at the head keeps failing: it can be discarded (`discardStuck`) */
    syncStuck: syncState.stuck,
    /** true when the server refused the data of a change (or one was discarded) */
    syncInvalid: syncState.invalid,
    /** true when a session started here was refused (another device has one open) */
    sessionRefused,
    /** true when a session was not deleted, because it had changed on another device */
    sessionKept,
    /** true when another device changed what this screen tried to save */
    syncConflict: syncState.conflict,
    /** true when a new record reached the server too late (STALE_CREATE_MS) and was refused */
    syncExpired: syncState.expired,
    /** true when the account reached its record limit and a new record was not saved */
    syncFull: syncState.full,
    /** grows when the server shows that this screen is behind (use-data-refresh.ts) */
    outdated,
    canReplaceData,
    replaceData,
    changeCount: changes.read,
    /** false until the changes left by a previous visit are on top of the data */
    restored,
    /** true while a change is still on its way to the server (or waiting to retry) */
    saving: syncState.pending > 0 || noteWaiting,
    savePending,
    /** forgets the changes not saved: the person left the account */
    dropPending: queue.clear,
    /** retries the queue now ("Tentar de novo") */
    retrySync: queue.retryNow,
    /** drops the change that keeps failing and goes on with the rest */
    discardStuck: queue.discardStuck,
  };
}
