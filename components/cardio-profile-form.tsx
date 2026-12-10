import { useState } from "react";
import type { CardioProfile, Sex } from "@/types";
import { Stepper } from "./stepper";
import { CARDIO_LIMITS, inRange } from "@/lib/cardio";
import { cn } from "@/lib/cn";
import { useStore } from "@/hooks/use-store";

const SEXES: { value: Sex; label: string }[] = [
  { value: "male", label: "Masculino" },
  { value: "female", label: "Feminino" },
];

const { weightKg: WEIGHT, age: AGE } = CARDIO_LIMITS;

/** Erro do campo já preenchido e fora da faixa (vazio não é erro: o perfil só não salva). */
const rangeError = (value: string, range: { min: number; max: number }, text: string) =>
  value.trim() !== "" && !inRange(Number.parseFloat(value), range) ? text : undefined;

function parse(
  weight: string,
  age: string,
  sex: Sex | null,
): CardioProfile | null {
  const weightKg = Number.parseFloat(weight);
  const years = Number.parseFloat(age);
  if (!inRange(weightKg, WEIGHT) || !inRange(years, AGE) || !sex) return null;
  return { weightKg, age: years, sex };
}

/** Body data for the cardio estimates; saves as soon as everything is valid. */
export const CardioProfileForm = () => {
  const { cardioProfile, saveCardioProfile } = useStore();
  const [weight, setWeight] = useState(
    cardioProfile ? String(cardioProfile.weightKg) : "",
  );
  const [age, setAge] = useState(cardioProfile ? String(cardioProfile.age) : "");
  const [sex, setSex] = useState<Sex | null>(cardioProfile?.sex ?? null);
  // o erro aparece ao sair do campo (ou ao usar os botões), e não a cada tecla
  const [touched, setTouched] = useState({ weight: false, age: false });
  const [saved, setSaved] = useState(false);

  const weightError = touched.weight
    ? rangeError(weight, WEIGHT, `Use um peso entre ${WEIGHT.min} e ${WEIGHT.max} kg.`)
    : undefined;
  const ageError = touched.age ? rangeError(age, AGE, `Use uma idade entre ${AGE.min} e ${AGE.max} anos.`) : undefined;

  const update = (w: string, a: string, s: Sex | null) => {
    setWeight(w);
    setAge(a);
    setSex(s);
    const parsed = parse(w, a, s);
    if (parsed) saveCardioProfile(parsed);
    setSaved(parsed !== null);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <Stepper
          label="Peso (kg)"
          value={weight}
          onChange={(v) => update(v, age, sex)}
          onBlur={() => setTouched((t) => ({ ...t, weight: true }))}
          error={weightError}
          step={0.5}
          min={WEIGHT.min}
          placeholder="—"
        />
        <Stepper
          label="Idade (anos)"
          value={age}
          onChange={(v) => update(weight, v, sex)}
          onBlur={() => setTouched((t) => ({ ...t, age: true }))}
          error={ageError}
          step={1}
          min={AGE.min}
          placeholder="—"
        />
      </div>

      <div>
        <p className="mb-1.5 text-xs font-semibold text-muted-foreground">
          Sexo (usado na estimativa da FC máxima)
        </p>
        <div role="group" aria-label="Sexo" className="grid grid-cols-2 gap-1 rounded-[14px] bg-background p-1">
          {SEXES.map((s) => (
            <button
              key={s.value}
              onClick={() => update(weight, age, s.value)}
              aria-pressed={sex === s.value}
              className={cn(
                "h-10 rounded-[10px] text-sm transition-colors",
                sex === s.value
                  ? "bg-muted font-extrabold text-foreground"
                  : "font-semibold text-muted-foreground hover:text-foreground",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* sempre montada: o perfil salva sozinho, então o aviso diz quando ele foi salvo */}
      <p role="status" className="text-xs text-muted-foreground">
        {saved
          ? "Perfil salvo."
          : !sex && inRange(Number.parseFloat(weight), WEIGHT) && inRange(Number.parseFloat(age), AGE)
            ? "Escolha o sexo para salvar o perfil."
            : ""}
      </p>
    </div>
  );
};
