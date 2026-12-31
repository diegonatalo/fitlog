import { useId, useRef, useState } from "react";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import type { WorkoutSet } from "@/types";
import { loadTypeMeta } from "@/types";
import { durationText, parseSetInput } from "@/lib/set-input";
import { LIMITS } from "@/lib/validation";
import { DurationInput } from "./duration-input";
import { SetLimitNotice } from "./set-limit-notice";
import { Stepper } from "./stepper";

type EditSetDialogProps = {
  set: WorkoutSet;
  onClose: () => void;
  onSave: (patch: { load: number; reps: number; note: string }) => void;
  /** quando presente, o diálogo também oferece remover a série */
  onRemove?: () => void;
};

export const EditSetDialog = ({ set, onClose, onSave, onRemove }: EditSetDialogProps) => {
  const noteId = useId();
  const meta = loadTypeMeta(set.loadType);
  // o que o diálogo mostrou ao abrir: um campo que não foi mexido não desfaz o que mudou em outro aparelho
  const [shown] = useState(() => ({
    load: meta.hasReps ? String(set.load) : durationText(set.load),
    reps: String(set.reps),
    note: set.note ?? "",
  }));
  const [load, setLoad] = useState(shown.load);
  const [reps, setReps] = useState(shown.reps);
  const [note, setNote] = useState(shown.note);

  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, onClose);

  const input = parseSetInput(load, reps, meta);
  // um tempo que não foi mexido fica como está, mesmo acima do teto de hoje (dá para anotar a série)
  const keptTime = !meta.hasReps && load === shown.load;
  const valid = keptTime || input.valid;
  const tooBig = !keptTime && input.tooBig;

  const save = () =>
    onSave({
      load: load === shown.load ? set.load : input.load,
      reps: reps === shown.reps ? set.reps : input.reps,
      note: note === shown.note ? (set.note ?? "") : note,
    });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Editar série"
        onClick={(e) => e.stopPropagation()}
        className="w-full rounded-t-[32px] border-t border-border bg-card p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl sm:max-w-md sm:rounded-[30px] sm:border"
      >
        <h2 className="mb-4 text-2xl font-extrabold font-stretch-semi-expanded">Editar série</h2>

        <div className="grid grid-cols-2 gap-3">
          {meta.hasReps ? (
            <>
              <Stepper
                label={meta.loadLabel}
                value={load}
                onChange={setLoad}
                step={meta.step}
              />
              <Stepper
                label="Repetições"
                value={reps}
                onChange={(v) => setReps(v.replace(/[^\d]/g, "").slice(0, 5))}
                step={1}
              />
            </>
          ) : (
            <DurationInput meta={meta} value={load} onChange={setLoad} />
          )}
        </div>
        {tooBig && <SetLimitNotice meta={meta} />}

        <label
          htmlFor={noteId}
          className="mb-1.5 mt-4 block text-xs font-semibold text-muted-foreground"
        >
          Observação (opcional)
        </label>
        <input
          id={noteId}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={LIMITS.setNote}
          placeholder="Ex: falha na última, ajuste do banco..."
          className="h-13 w-full rounded-2xl border border-field bg-background px-4 text-base outline-none focus:ring-2 focus:ring-ring"
        />

        <div className="mt-5 flex gap-2">
          <button
            onClick={onClose}
            className="h-13 flex-1 rounded-2xl border border-input font-bold hover:bg-muted"
          >
            Cancelar
          </button>
          <button
            onClick={save}
            disabled={!valid}
            className="h-13 flex-1 rounded-2xl bg-primary font-extrabold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-40"
          >
            Salvar
          </button>
        </div>
        {onRemove && (
          <button
            onClick={onRemove}
            className="mt-3 h-12 w-full rounded-2xl text-sm font-bold text-destructive hover:bg-destructive/10"
          >
            Remover série
          </button>
        )}
      </div>
    </div>
  );
};
