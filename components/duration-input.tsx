import type { LoadTypeMeta } from "@/types";
import { Stepper } from "./stepper";

type DurationInputProps = {
  meta: LoadTypeMeta;
  /** "minutos:segundos" (`durationText` e `parseDuration`) */
  value: string;
  onChange: (value: string) => void;
};

/** O tempo de uma série em dois campos: 45 segundos se digitam como 45, sem virar fração de minuto. */
export const DurationInput = ({ meta, value, onChange }: DurationInputProps) => {
  const [minutes, seconds = ""] = value.split(":");
  return (
    <>
      <Stepper label={meta.loadLabel} value={minutes} onChange={(v) => onChange(`${v}:${seconds}`)} step={meta.step} />
      <Stepper
        label="Segundos"
        value={seconds}
        onChange={(v) => onChange(`${minutes}:${v.replace(/[^\d]/g, "").slice(0, 4)}`)}
        step={5}
      />
    </>
  );
};
