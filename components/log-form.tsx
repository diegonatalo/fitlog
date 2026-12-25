import { useEffect, useState } from "react";
import { CheckIcon, FloppyDiskIcon, TrophyIcon } from "@phosphor-icons/react";
import type { Equipment } from "@/types";
import { equipmentMeta, loadTypeMeta } from "@/types";
import { DurationInput } from "./duration-input";
import { EquipmentToggle } from "./equipment-toggle";
import { SetLimitNotice } from "./set-limit-notice";
import { Stepper } from "./stepper";
import { cn } from "@/lib/cn";
import { durationText, parseSetInput } from "@/lib/set-input";

export type SetSuggestion = {
  load: number;
  reps: number;
};

type LogFormProps = {
  equipments: Equipment[];
  equipment: Equipment;
  onEquipmentChange: (equipment: Equipment) => void;
  /** pre-fills the inputs, usually with the last set made with this equipment */
  suggestion?: SetSuggestion;
  /** return true when the saved set is a new personal record */
  onSave: (load: number, reps: number) => boolean | void;
  /** drops the card chrome and title, for use inside another card */
  bare?: boolean;
  /** esconde a escolha de equipamento, quando quem usa a mostra em outro lugar */
  hideEquipment?: boolean;
};

type Feedback = "saved" | "record" | null;

export const LogForm = ({
  equipments,
  equipment,
  onEquipmentChange,
  suggestion,
  onSave,
  bare = false,
  hideEquipment = false,
}: LogFormProps) => {
  const meta = loadTypeMeta(equipmentMeta(equipment).loadType);
  const initialLoad = !suggestion ? "" : meta.hasReps ? String(suggestion.load) : durationText(suggestion.load);
  const initialReps = suggestion ? String(suggestion.reps) : "";
  const [load, setLoad] = useState(initialLoad);
  const [reps, setReps] = useState(initialReps);
  const [seenEquipment, setSeenEquipment] = useState(equipment);
  const [feedback, setFeedback] = useState<Feedback>(null);

  useEffect(() => {
    if (!feedback) return;
    const id = window.setTimeout(() => setFeedback(null), 1400);
    return () => window.clearTimeout(id);
  }, [feedback]);

  // switching equipment restarts the inputs from that equipment's last set
  if (seenEquipment !== equipment) {
    setSeenEquipment(equipment);
    setLoad(initialLoad);
    setReps(initialReps);
    setFeedback(null);
  }

  // mudar os valores já é outra série: o botão volta a salvar na hora
  const change = (set: (value: string) => void) => (value: string) => {
    set(value);
    setFeedback(null);
  };

  const { load: loadNum, reps: repsNum, valid, tooBig } = parseSetInput(load, reps, meta);

  const submit = () => {
    // um segundo toque enquanto o botão diz "Salvo!" gravaria a mesma série de novo
    if (!valid || feedback) return;
    const isRecord = onSave(loadNum, repsNum);
    // values stay in place: the next set is usually close to this one
    setFeedback(isRecord ? "record" : "saved");
  };

  return (
    <section
      className={cn(!bare && "rounded-3xl border border-border bg-card p-4")}
    >
      {!bare && (
        <h2 className="mb-3 font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
          Registrar série
        </h2>
      )}

      {!hideEquipment && equipments.length > 1 && (
        <EquipmentToggle
          options={equipments}
          value={equipment}
          onChange={onEquipmentChange}
        />
      )}

      <div className="mt-4 grid grid-cols-2 gap-3">
        {meta.hasReps ? (
          <>
            <Stepper
              label={meta.loadLabel}
              value={load}
              onChange={change(setLoad)}
              step={meta.step}
            />
            <Stepper
              label="Repetições"
              value={reps}
              onChange={change((v) => setReps(v.replace(/[^\d]/g, "").slice(0, 5)))}
              step={1}
            />
          </>
        ) : (
          <DurationInput meta={meta} value={load} onChange={change(setLoad)} />
        )}
      </div>
      {tooBig && <SetLimitNotice meta={meta} />}

      {/* sempre montada: o leitor de tela lê o retorno, que no botão dura só 1,4 s */}
      <p role="status" className="sr-only">
        {feedback === "record" ? "Série salva. Novo recorde!" : feedback === "saved" ? "Série salva." : ""}
      </p>

      <button
        onClick={submit}
        disabled={!valid}
        aria-disabled={feedback !== null || undefined}
        className={cn(
          "mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-base font-extrabold transition-all font-stretch-semi-expanded disabled:cursor-not-allowed disabled:opacity-40",
          feedback === "record"
            ? "bg-record text-record-foreground"
            : "bg-primary text-primary-foreground",
        )}
      >
        {feedback === "record" ? (
          <>
            <TrophyIcon size={20} weight="fill" /> Novo recorde!
          </>
        ) : feedback === "saved" ? (
          <>
            <CheckIcon size={20} weight="bold" /> Salvo!
          </>
        ) : (
          <>
            <FloppyDiskIcon size={20} weight="bold" /> Salvar
          </>
        )}
      </button>
    </section>
  );
};
