"use client";

import { useId, useState } from "react";
import { ArrowCounterClockwiseIcon, ClockIcon } from "@phosphor-icons/react";
import { canReopen, readFinishTime, toTimeInput } from "@/lib/finish-time";
import { paths } from "@/lib/paths";
import { Link, useNavigate } from "@/lib/router";
import { useNow } from "@/hooks/use-now";
import { useStore } from "@/hooks/use-store";
import { ConfirmDialog } from "@/components/confirm-dialog";
import type { WorkoutSession } from "@/types";

type FinishedSession = WorkoutSession & { finishedAt: number };

const button =
  "flex h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-input px-3 text-sm font-bold whitespace-nowrap hover:bg-muted";

/** O que dá para consertar num treino terminado: reabrir (só o recém-terminado) e corrigir o término. */
export const SessionEnd = ({ session }: { session: FinishedSession }) => {
  const store = useStore();
  const navigate = useNavigate();
  const now = useNow(60_000);
  const [editing, setEditing] = useState(false);
  const { activeSession } = store;
  const recent = canReopen(session, now);

  return (
    <div className="mb-4 flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {recent && !activeSession && (
          <button
            type="button"
            onClick={() => {
              store.reopenSession(session.id);
              navigate(paths.session(session.id), { replace: true });
            }}
            className={button}
          >
            <ArrowCounterClockwiseIcon size={16} weight="bold" aria-hidden="true" /> Reabrir treino
          </button>
        )}
        <button type="button" onClick={() => setEditing(true)} className={button}>
          <ClockIcon size={16} weight="bold" aria-hidden="true" /> Corrigir término
        </button>
      </div>
      {recent && activeSession && (
        <p className="text-sm text-muted-foreground text-pretty">
          Para reabrir este treino, finalize ou descarte antes o que está em andamento:{" "}
          <Link to={paths.session(activeSession.id)} className="font-bold text-foreground underline underline-offset-4">
            {activeSession.name}
          </Link>
          .
        </p>
      )}
      {editing && <FinishTimeDialog session={session} onClose={() => setEditing(false)} />}
    </div>
  );
};

const FinishTimeDialog = ({ session, onClose }: { session: FinishedSession; onClose: () => void }) => {
  const store = useStore();
  const id = useId();
  const [initial] = useState(() => toTimeInput(session.finishedAt));
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    if (value !== initial) {
      const result = readFinishTime(value, session.startedAt, Date.now());
      if ("error" in result) return setError(result.error);
      store.finishSession(session.id, result.at);
    }
    onClose();
  };

  return (
    <ConfirmDialog
      title="Corrigir término"
      description="A duração do treino e as médias passam a usar o novo horário."
      confirmLabel="Salvar"
      cancelLabel="Cancelar"
      destructive={false}
      onConfirm={save}
      onCancel={onClose}
    >
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-muted-foreground">
        Término do treino
      </label>
      <input
        id={id}
        type="datetime-local"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setError(null);
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-erro` : undefined}
        className="h-13 w-full min-w-0 rounded-2xl border border-field bg-background px-4 text-base outline-none focus:ring-2 focus:ring-ring"
      />
      {error && (
        <p id={`${id}-erro`} role="alert" className="mt-1.5 text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </ConfirmDialog>
  );
};
