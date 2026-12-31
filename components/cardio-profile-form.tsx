import Link from "next/link";
import { useId, useState } from "react";
import type { CardioProfile, Sex } from "@/types";
import { Stepper } from "./stepper";
import { ConfirmDialog } from "./confirm-dialog";
import { CARDIO_LIMITS, inRange } from "@/lib/cardio";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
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

/**
 * Body data for the cardio estimates; saves as soon as everything is valid.
 * Health data (LGPD, art. 11, I): the fields only open after the person ticks the
 * consent box, and unticking it erases the profile and the saved cardio sessions.
 */
export const CardioProfileForm = () => {
  const consentId = useId();
  const { cardioProfile, saveCardioProfile, healthConsentAt, giveHealthConsent, revokeHealthConsent } = useStore();
  const consented = healthConsentAt !== null;
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [weight, setWeight] = useState(
    cardioProfile ? String(cardioProfile.weightKg) : "",
  );
  const [age, setAge] = useState(cardioProfile ? String(cardioProfile.age) : "");
  const [sex, setSex] = useState<Sex | null>(cardioProfile?.sex ?? null);
  // o perfil mudou por baixo (em outro aparelho): o campo que a pessoa não mexeu acompanha
  const [shown, setShown] = useState(cardioProfile);
  if (shown !== cardioProfile) {
    setShown(cardioProfile);
    const untouched = (text: string, was?: number) => (was === undefined ? text === "" : Number.parseFloat(text) === was);
    if (untouched(weight, shown?.weightKg)) setWeight(cardioProfile ? String(cardioProfile.weightKg) : "");
    if (untouched(age, shown?.age)) setAge(cardioProfile ? String(cardioProfile.age) : "");
    if (sex === (shown?.sex ?? null)) setSex(cardioProfile?.sex ?? null);
  }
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

  const revoke = () => {
    revokeHealthConsent();
    setConfirmRevoke(false);
    setWeight("");
    setAge("");
    setSex(null);
    setTouched({ weight: false, age: false });
    setSaved(false);
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground text-pretty">
        Peso, idade e sexo são <strong className="text-foreground">dados de saúde</strong>. Ficam na sua conta só para
        estimar calorias e frequência cardíaca, junto com cada cardio salvo. Preencher é opcional.{" "}
        <Link href="/privacidade#dados-de-saude" className="font-semibold text-accent-text underline underline-offset-2">
          Saiba mais
        </Link>
      </p>
      <div className="flex items-start gap-3">
        <input
          id={consentId}
          type="checkbox"
          checked={consented}
          onChange={(e) => (e.target.checked ? giveHealthConsent() : setConfirmRevoke(true))}
          className="mt-0.5 size-5 shrink-0 accent-accent"
        />
        <label htmlFor={consentId} className="text-sm font-semibold text-pretty">
          Autorizo o FitLog a guardar meu peso, idade e sexo e as estimativas do cardio
        </label>
      </div>
      <p className="text-xs text-muted-foreground">
        {consented
          ? `Autorizado em ${formatDate(healthConsentAt)}. Desmarque para retirar: o perfil e o cardio salvo são apagados.`
          : "Marque a caixa para preencher o perfil."}
      </p>

      {/* sem a autorização, os campos ficam desligados e nada é gravado */}
      <fieldset disabled={!consented} className="flex flex-col gap-3 disabled:opacity-50">
      <legend className="sr-only">Perfil do cardio</legend>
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
      </fieldset>

      {confirmRevoke && (
        <ConfirmDialog
          title="Retirar a autorização?"
          description="Peso, idade e sexo e todas as sessões de cardio salvas são apagados para sempre. Os treinos continuam."
          confirmLabel="Retirar e apagar"
          cancelLabel="Cancelar"
          onConfirm={revoke}
          onCancel={() => setConfirmRevoke(false)}
        />
      )}
    </div>
  );
};
