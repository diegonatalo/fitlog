import { MinusIcon, PlusIcon } from "@phosphor-icons/react";
import { useId } from "react";

type StepperProps = {
  label: string;
  value: string;
  onChange: (v: string) => void;
  step: number;
  min?: number;
  placeholder?: string;
  /** mensagem de erro, ligada ao campo por aria-describedby */
  error?: string;
  onBlur?: () => void;
};

export const Stepper = ({
  label,
  value,
  onChange,
  step,
  min = 0,
  placeholder = "0",
  error,
  onBlur,
}: StepperProps) => {
  const id = useId();

  const bump = (delta: number) => {
    const n = Number.parseFloat(value) || 0;
    onChange(String(Math.max(min, +(n + delta).toFixed(2))));
  };

  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-xs font-semibold text-muted-foreground"
      >
        {label}
      </label>
      <div
        className={
          error
            ? "flex h-14 items-center overflow-hidden rounded-2xl border-[1.5px] border-destructive bg-background focus-within:ring-2 focus-within:ring-ring"
            : "flex h-14 items-center overflow-hidden rounded-2xl border border-field bg-background focus-within:ring-2 focus-within:ring-ring"
        }
      >
        <button
          type="button"
          aria-label={`Diminuir ${label}`}
          onClick={() => bump(-step)}
          className="grid h-14 w-11 shrink-0 place-items-center text-muted-foreground hover:bg-muted active:bg-muted"
        >
          <MinusIcon size={18} weight="bold" />
        </button>
        <input
          id={id}
          type="number"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-erro` : undefined}
          className="w-full min-w-0 bg-transparent text-center font-mono text-[22px] font-bold outline-none"
        />
        <button
          type="button"
          aria-label={`Aumentar ${label}`}
          onClick={() => bump(step)}
          className="grid h-14 w-11 shrink-0 place-items-center text-muted-foreground hover:bg-muted active:bg-muted"
        >
          <PlusIcon size={18} weight="bold" />
        </button>
      </div>
      {error && (
        <p id={`${id}-erro`} className="mt-1.5 text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
};
